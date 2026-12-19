-- Review-only initializer for a separately authorized, single owner run.
-- KEYS: project RPM, TPM, RPD, reconciliation; existing app RPM, TPM, RPD;
-- acceptance record. Derive them using the existing HMAC helpers.
-- ARGV[1]: reviewed evidence/config JSON. No network invocation in this file.
local ok, c = pcall(cjson.decode, ARGV[1] or "")
if not ok or type(c) ~= "table" or #KEYS ~= 8 then return {-1,0} end
local clock = redis.call("TIME")
local now = tonumber(clock[1])*1000 + math.floor(tonumber(clock[2])/1000)
local function integer(v, low, high)
  return type(v) == "number" and math.floor(v) == v and v >= low and v <= high
end
if type(c.epoch) ~= "string" or #c.epoch < 16 or #c.epoch > 80
  or not string.match(c.epoch, "^[A-Za-z0-9_-]+$")
  or type(c.projectId) ~= "string" or #c.projectId > 100 or not string.match(c.projectId, "^[A-Za-z0-9][A-Za-z0-9_.-]*$")
  or type(c.model) ~= "string" or #c.model > 100 or not string.match(c.model, "^gemini-[a-z0-9.-]+$")
  or not integer(c.dayStart, now-90000000, now)
  or not integer(c.dayEnd, now+1, now+90000000)
  or not integer(c.dayEnd-c.dayStart, 82800000,90000000)
  or not integer(c.verifiedAt, now-86399999, now)
  or not integer(c.observedAt, c.dayStart, now)
  or not integer(c.quietSince, c.dayStart, c.observedAt-240000)
  or not integer(c.baselineRpd, 1, 388) then return {-1,0} end
local expiresAt = math.min(now+3600000,c.dayEnd,c.verifiedAt+86400000)
-- Conservatively reserve the complete preceding minute. This avoids
-- assuming empty recent metrics imply zero. Wait for this cell to expire.
local minuteExpiry = (math.floor(now/5000)+1)*5000+60000
if expiresAt <= minuteExpiry then return {-1,0} end
local seen = {}
for _,key in ipairs(KEYS) do
  if seen[key] or not string.match(key, "^thinkstep:staging15b1:{v1}:")
    or redis.call("GET",key) then return {-1,0} end
  seen[key]=true
end
local reconciliation = {
  epoch=c.epoch, projectId=c.projectId, model=c.model, validUntil=expiresAt,
  dayStart=c.dayStart, dayEnd=c.dayEnd, expected={minuteExpiry,minuteExpiry,c.dayEnd}
}
local acceptance = {
  epoch=c.epoch, projectId=c.projectId, model=c.model, armedAt=now, expiresAt=expiresAt,
  starts=0, sessions={}, submissions={}, dispatches={}
}
-- Encode all values before the first write. An uncertain result requires
-- reconciliation; never rerun against existing state.
local rpmJson=cjson.encode({{minuteExpiry,12}})
local tpmJson=cjson.encode({{minuteExpiry,200000}})
local dailyJson=cjson.encode({{c.dayEnd,c.baselineRpd}})
local ledgerJson=cjson.encode(reconciliation)
local acceptanceJson=cjson.encode(acceptance)
redis.call("PSETEX",KEYS[1],minuteExpiry-now,rpmJson)
redis.call("PSETEX",KEYS[2],minuteExpiry-now,tpmJson)
redis.call("PSETEX",KEYS[3],c.dayEnd-now,dailyJson)
redis.call("PSETEX",KEYS[4],expiresAt-now,ledgerJson)
redis.call("PSETEX",KEYS[8],expiresAt-now,acceptanceJson)
return {1,expiresAt}
