-- Operator-only zero-baseline initialization after verified exclusive-custody
-- quiet/reset reconciliation. Never renew or replace existing authority.
local ok, c = pcall(cjson.decode, ARGV[1] or '')
if not ok or type(c) ~= 'table' or #KEYS ~= 4 then return {-1,0} end
local t = redis.call('TIME')
local now = tonumber(t[1])*1000 + math.floor(tonumber(t[2])/1000)
if c.baseline ~= 0 or c.custodyQuietResetVerified ~= true
 or type(c.epoch) ~= 'string' or #c.epoch < 16 or #c.epoch > 80
 or not string.match(c.epoch,'^[A-Za-z0-9_-]+$')
 or type(c.projectId) ~= 'string' or type(c.model) ~= 'string'
 or type(c.dayStart) ~= 'number' or type(c.dayEnd) ~= 'number'
 or c.dayStart > now or c.dayEnd <= now or c.dayEnd-c.dayStart < 82800000
 or c.dayEnd-c.dayStart > 90000000
 or type(c.quietSince) ~= 'number' or c.quietSince > c.dayStart
 or now-c.dayStart < 900000
 or type(c.verifiedAt) ~= 'number' or c.verifiedAt > now
 or now-c.verifiedAt > 86400000 then return {-1,0} end
local seen = {}
for _,key in ipairs(KEYS) do
 if seen[key] or not string.match(key,'^thinkstep:staging15b1:{v1}:project%-')
  or redis.call('GET',key) then return {-1,0} end
 seen[key]=true
end
local expiry=math.min(c.dayEnd,c.verifiedAt+86400000)
if expiry <= now then return {-1,0} end
local ledger=cjson.encode({epoch=c.epoch,projectId=c.projectId,model=c.model,
 dayStart=c.dayStart,dayEnd=c.dayEnd,validUntil=expiry,expected={0,0,0}})
redis.call('PSETEX',KEYS[4],expiry-now,ledger)
return {1,expiry}
