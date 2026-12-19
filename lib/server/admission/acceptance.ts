import 'server-only'
import { z } from 'zod'
import { admissionKey } from './keys'
import { pacificWindow } from './budget'
import type { AdmissionDecision } from './index'
import type { ProjectQuotaEval } from './project-quota'
import { readAdmissionReply } from './diagnostics'

export const acceptanceScript = `
local raw = redis.call("GET", KEYS[1])
if not raw or string.len(raw) > 8192 then return {-1,0} end
local s = cjson.decode(raw)
local clock = redis.call("TIME")
local now = tonumber(clock[1])*1000 + math.floor(tonumber(clock[2])/1000)
local function int(v, lo, hi)
  return type(v) == "number" and v >= lo and v <= hi and v == math.floor(v)
end
if type(s) ~= "table" or s.epoch ~= ARGV[1] or s.projectId ~= ARGV[2] or s.model ~= ARGV[3]
  or not int(s.armedAt, math.max(now-3600000,tonumber(ARGV[8])), now)
  or not int(s.expiresAt, now+1, math.min(s.armedAt+3600000, tonumber(ARGV[4])))
  or not int(s.starts, 0, 3) or type(s.sessions) ~= "table" or #s.sessions > s.starts
  or type(s.submissions) ~= "table" or #s.submissions > 9
  or type(s.dispatches) ~= "table" or #s.dispatches > 12 then return {-1,0} end
local function validList(list)
  for k,_ in pairs(list) do
    if not int(k,1,#list) then return false end
  end
  return true
end
if not validList(s.sessions) or not validList(s.submissions) or not validList(s.dispatches) then return {-1,0} end
for _,list in ipairs({s.sessions,s.submissions}) do
  local seen={}
  for _,id in ipairs(list) do
    if type(id) ~= "string" or #id < 1 or #id > 80 or seen[id] then return {-1,0} end
    seen[id]=true
  end
end
local total, minuteCount, minuteTokens = 0, 0, 0
for _,d in ipairs(s.dispatches) do
  if type(d) ~= "table" or #d ~= 2 or not validList(d) or not int(d[1],s.armedAt,now) or not int(d[2],1,50000) then return {-1,0} end
  total = total + d[2]
  if d[1] > now-60000 then minuteCount=minuteCount+1; minuteTokens=minuteTokens+d[2] end
end
if total > 100000 then return {-1,0} end
local function contains(list, value)
  for _,item in ipairs(list) do if item == value then return true end end
  return false
end
local op = ARGV[5]
local function deny() return {0,math.max(1,s.expiresAt-now)} end
if op == "start" then
  if s.starts >= 3 then return deny() end
  s.starts=s.starts+1
elseif op == "bind" then
  if not contains(s.sessions,ARGV[6]) then
    if #s.sessions >= s.starts then return deny() end
    s.sessions[#s.sessions+1]=ARGV[6]
  end
elseif op == "submit" then
  if not contains(s.sessions,ARGV[6]) then return {-1,0} end
  local id=ARGV[6]..":"..ARGV[7]
  if not contains(s.submissions,id) then
    if #s.submissions >= 9 then return deny() end
    s.submissions[#s.submissions+1]=id
  end
elseif op == "dispatch" then
  local units=tonumber(ARGV[6])
  if not int(units,1,50000) then return deny() end
  if #s.dispatches >= 12 or total+units > 100000 then return deny() end
  if minuteCount >= 6 or minuteTokens+units > 50000 then return {0,60000} end
  s.dispatches[#s.dispatches+1]={now,units}
else return {-1,0} end
redis.call("PSETEX",KEYS[1],s.expiresAt-now,cjson.encode(s))
return {1,0}
`

export function acceptanceKey(secret: Uint8Array, prefix: string, projectId: string, model: string, epoch: string) {
  return admissionKey(secret, prefix, 'owner-acceptance', projectId, model, epoch)
}

export function createAcceptanceBudget(evaluate: ProjectQuotaEval, key: string,
  scope: { projectId: string; model: string; epoch: string }) {
  return async (op: 'start' | 'bind' | 'submit' | 'dispatch', value = '', requestId = ''): Promise<AdmissionDecision> => {
    try {
      const [start,end] = pacificWindow(Date.now())
      const result = await readAdmissionReply(`acceptance_${op}`, () =>
        evaluate(acceptanceScript,[key],[scope.epoch,scope.projectId,scope.model,String(end),op,value,requestId,String(start)]),
        z.tuple([z.number().int(),z.number().int().nonnegative()]))
      if (!result) return { allowed: false, status: 503, code: 'admission_unavailable', retryAfter: 1, retryable: true, attemptConsumed: false }
      if (result[0] === 1 && result[1] === 0) return { allowed: true }
      if (result[0] === 0 && result[1] > 0) return { allowed: false, status: 429, code: 'rate_limited',
        retryAfter: Math.ceil(result[1]/1000), retryable: true, attemptConsumed: false }
    } catch { /* Uncertain reservations remain charged. */ }
    return { allowed: false, status: 503, code: 'admission_unavailable', retryAfter: 1, retryable: true, attemptConsumed: false }
  }
}
export type AcceptanceBudget = ReturnType<typeof createAcceptanceBudget>
