"""Focused Lua regression. Requires fakeredis[lua]==2.34.1 and redis==6.4.0 in an isolated test environment.

Executes the actual admission and project guard scripts with a local Redis
emulator and Lua runtime. It makes no network connection.
"""
import concurrent.futures
import json
import re
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import fakeredis

root = Path(__file__).resolve().parents[1]
atomic = (root / "lib/server/admission/atomic.ts").read_text().split('export const admissionScript = `', 1)[1].split('`;', 1)[0]
source = (root / "lib/server/admission/project-quota.ts").read_text()
parts = re.search(r'export const projectQuotaScript = `(.*?)` \+ admissionScript.replace\(\'return \{1, 0\}\', `(.*?)`\)', source, re.S)
assert parts
script = parts[1] + atomic.replace("return {1, 0}", parts[2])
now = int(time.time() * 1000)
local = datetime.now(ZoneInfo("America/Los_Angeles")).replace(hour=0, minute=0, second=0, microsecond=0)
start = int(local.timestamp() * 1000)
end = int((local + timedelta(days=1)).timestamp() * 1000)
keys = ["synthetic:{quota}:rpm", "synthetic:{quota}:tpm", "synthetic:{quota}:rpd", "synthetic:{quota}:ledger"]
epoch = "synthetic_epoch_01"
windows = [
    {"kind": "rolling", "limit": 2, "units": 1, "window": 60000, "bucket": 5000},
    {"kind": "rolling", "limit": 1000, "units": 20, "window": 60000, "bucket": 5000},
    {"kind": "daily", "limit": 10, "units": 1, "start": start, "endAt": end},
]
args = [json.dumps(windows), epoch, json.dumps(["synthetic-project", "gemini-synthetic"])]
ledger = {"epoch": epoch, "projectId": "synthetic-project", "model": "gemini-synthetic",
          "dayStart": start, "dayEnd": end, "validUntil": min(now + 3600000, end), "expected": [0, 0, 0]}
server = fakeredis.FakeServer()
db = fakeredis.FakeRedis(server=server)


def reserve(client=db, request=args):
    return client.eval(script, len(keys), *keys, *request)


def seed(record=ledger):
    db.flushall()
    db.set(keys[-1], json.dumps(record))


assert reserve() == [-1, 0]
seed()
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    results = list(pool.map(lambda _: reserve(fakeredis.FakeRedis(server=server)), range(12)))
assert sum(r == [1, 0] for r in results) == 2, results
assert sum(r[0] == 0 for r in results) == 10, results
assert reserve(fakeredis.FakeRedis(server=server))[0] == 0  # new worker retains quota
db.delete(keys[0])
assert reserve() == [-1, 0]  # lost active counter
seed({**ledger, "validUntil": now - 1})
assert reserve() == [-1, 0]
seed({**ledger, "dayStart": start - 86400000})
assert reserve() == [-1, 0]
seed()
assert reserve(request=[args[0], "different_epoch_01", args[2]]) == [-1, 0]
db.set(keys[-1], "corrupt")
try:
    reserve()
except Exception:
    pass  # Redis error propagates into the authority's 503 path.
else:
    raise AssertionError("Corrupt reconciliation state must reject")
print("PASS actual Lua in local emulator · missing baseline, 12 concurrent callers, atomic cap, worker restart, lost counter, stale/day/epoch state")
