import "server-only";

// All keys share a Redis hash tag. Read, validate and decide every counter
// before writing any of them. Stored cells contain only expiry times and counts.
export const admissionScript = `
local windows = cjson.decode(ARGV[1])
local clock = redis.call("TIME")
local now = tonumber(clock[1]) * 1000 + math.floor(tonumber(clock[2]) / 1000)
local pending = {}
local retry = 0

local function is_int(value, low, high)
  return type(value) == "number" and value >= low and value <= high and math.floor(value) == value
end

if #KEYS < 1 or #KEYS > 7 or #KEYS ~= #windows then return {-1, 0} end
local seen = {}
for i, key in ipairs(KEYS) do
  local w = windows[i]
  if seen[key] or not is_int(w.limit, 1, 1000000000) or not is_int(w.units, 1, 1000000000) then return {-1, 0} end
  seen[key] = true
  local rolling = w.kind == "rolling"
  local daily = w.kind == "daily"
  local expiry
  if daily then
    if not is_int(w.start, now - 90000000, now) or not is_int(w.endAt, now + 1, now + 90000000) then return {-1, 0} end
    expiry = w.endAt
  else
    if not is_int(w.window, 1, 600000) then return {-1, 0} end
    if rolling then
      if not is_int(w.bucket, 1, w.window) or w.window / w.bucket > 60 then return {-1, 0} end
      expiry = (math.floor(now / w.bucket) + 1) * w.bucket + w.window
    elseif w.kind == "fixed" then
      expiry = now + w.window
    else
      return {-1, 0}
    end
  end

  local cells = {}
  local total = 0
  local raw = redis.call("GET", key)
  if raw then
    if string.len(raw) > 8192 then return {-1, 0} end
    local old = cjson.decode(raw)
    if type(old) ~= "table" or #old < 1 or #old > (rolling and 62 or 1) then return {-1, 0} end
    local last = 0
    for _, cell in ipairs(old) do
      if type(cell) ~= "table" or #cell ~= 2 or not is_int(cell[1], last + 1, expiry)
        or not is_int(cell[2], 1, 1000000000) then return {-1, 0} end
      last = cell[1]
      if last > now then
        if daily and last ~= expiry then return {-1, 0} end
        if w.kind == "fixed" then expiry = last end
        cells[#cells + 1] = cell
        total = total + cell[2]
      end
    end
  end

  if total + w.units > w.limit then
    local wait = expiry - now
    for _, cell in ipairs(cells) do
      total = total - cell[2]
      if total + w.units <= w.limit then
        wait = cell[1] - now
        break
      end
    end
    retry = math.max(retry, wait)
  else
    local tail = cells[#cells]
    if tail and tail[1] == expiry then
      tail[2] = tail[2] + w.units
    else
      cells[#cells + 1] = {expiry, w.units}
    end
    pending[i] = {cjson.encode(cells), expiry - now}
  end
end

if retry > 0 then return {0, retry} end
for i, key in ipairs(KEYS) do
  redis.call("PSETEX", key, pending[i][2], pending[i][1])
end
return {1, 0}
`;

export type Window = {
  limit: number;
  units: number;
} & ({ kind: "rolling"; window: number; bucket: number } |
  { kind: "fixed"; window: number } | { kind: "daily"; start: number; endAt: number });

export type RedisEval = (keys: string[], windows: Window[]) => Promise<unknown>;
