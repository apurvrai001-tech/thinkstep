-- Proposed renewal after explicit approval. Preserve both daily cells and
-- cumulative acceptance usage. No network invocation is included.
-- Same eight-key order as owner-ledger-initialize.lua.
local ok,c=pcall(cjson.decode,ARGV[1] or "")
if not ok or type(c)~="table" or #KEYS~=8 then return {-1,0} end
local clock=redis.call("TIME")
local now=tonumber(clock[1])*1000+math.floor(tonumber(clock[2])/1000)
local function int(v,lo,hi)
  return type(v)=="number" and math.floor(v)==v and v>=lo and v<=hi
end
if type(c.epoch)~="string" or #c.epoch<16 or #c.epoch>80
  or not string.match(c.epoch,"^[A-Za-z0-9_-]+$")
  or type(c.projectId)~="string" or #c.projectId>100 or not string.match(c.projectId,"^[A-Za-z0-9][A-Za-z0-9_.-]*$")
  or type(c.model)~="string" or #c.model>100 or not string.match(c.model,"^gemini-[a-z0-9.-]+$")
  or not int(c.dayStart,now-90000000,now) or not int(c.dayEnd,now+1,now+90000000)
  or not int(c.dayEnd-c.dayStart,82800000,90000000)
  or not int(c.verifiedAt,now-86399999,now)
  or not int(c.observedAt,c.dayStart,now)
  or not int(c.quietSince,c.dayStart,c.observedAt-240000)
  or not int(c.previousExpiry,c.dayStart,c.observedAt)
  or not int(c.projectDaily,1,400) or not int(c.appDaily,1,12)
  or not int(c.carriedStarts,1,2) or not int(c.carriedSubmissions,1,8)
  or not int(c.carriedDispatches,1,11) or c.appDaily~=c.carriedDispatches
  or not int(c.carriedInputTokens,c.carriedDispatches,99999)
  or c.projectDaily+12-c.carriedDispatches>400 then return {-1,0} end
local expiresAt=math.min(now+3600000,c.dayEnd,c.verifiedAt+86400000)
local minuteExpiry=(math.floor(now/5000)+1)*5000+60000
if expiresAt<=minuteExpiry then return {-1,0} end
local seen={}
for i,key in ipairs(KEYS) do
  if seen[key] or not string.match(key,"^thinkstep:staging15b1:{v1}:") then return {-1,0} end
  seen[key]=true
  local raw=redis.call("GET",key)
  if i==3 or i==7 then
    if not raw or string.len(raw)>8192 then return {-1,0} end
    local decoded=cjson.decode(raw)
    local count=i==3 and c.projectDaily or c.appDaily
    if type(decoded)~="table" or #decoded~=1 or type(decoded[1])~="table"
      or #decoded[1]~=2 or decoded[1][1]~=c.dayEnd or decoded[1][2]~=count then return {-1,0} end
  elseif raw then return {-1,0} end
end
-- The expired record cannot be recovered. Explicit accounting placeholders
-- preserve its verified aggregate charges without inventing historical UUIDs.
-- The synthetic minute timestamps conservatively debit the renewal minute.
local sessions,submissions,dispatches={},{},{}
for i=1,c.carriedStarts do sessions[i]="carried-session-"..i end
for i=1,c.carriedSubmissions do submissions[i]="carried-submission-"..i end
local units=math.floor(c.carriedInputTokens/c.carriedDispatches)
local remainder=c.carriedInputTokens%c.carriedDispatches
for i=1,c.carriedDispatches do
  local charge=units+(i<=remainder and 1 or 0)
  if not int(charge,1,50000) then return {-1,0} end
  dispatches[i]={now,charge}
end
local recon={epoch=c.epoch,projectId=c.projectId,model=c.model,validUntil=expiresAt,
  dayStart=c.dayStart,dayEnd=c.dayEnd,expected={minuteExpiry,minuteExpiry,c.dayEnd}}
local acceptance={epoch=c.epoch,projectId=c.projectId,model=c.model,armedAt=now,expiresAt=expiresAt,
  starts=c.carriedStarts,sessions=sessions,submissions=submissions,dispatches=dispatches,
  carryForward={previousExpiry=c.previousExpiry,starts=c.carriedStarts,submissions=c.carriedSubmissions,
    dispatches=c.carriedDispatches,inputTokens=c.carriedInputTokens}}
local rpm=cjson.encode({{minuteExpiry,12}})
local tpm=cjson.encode({{minuteExpiry,200000}})
local ledger=cjson.encode(recon)
local run=cjson.encode(acceptance)
redis.call("PSETEX",KEYS[1],minuteExpiry-now,rpm)
redis.call("PSETEX",KEYS[2],minuteExpiry-now,tpm)
redis.call("PSETEX",KEYS[4],expiresAt-now,ledger)
redis.call("PSETEX",KEYS[8],expiresAt-now,run)
-- KEYS[3] and KEYS[7] are deliberately untouched, including their TTLs.
return {1,expiresAt}
