"""Execute the actual acceptance Lua with isolated synthetic Redis state."""
import concurrent.futures
import json
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import fakeredis

script = (Path(__file__).resolve().parents[1] / "lib/server/admission/acceptance.ts").read_text().split("export const acceptanceScript = `", 1)[1].split("`", 1)[0]
server = fakeredis.FakeServer()
db = fakeredis.FakeRedis(server=server)
key = "synthetic:{quota}:owner"
now = int(time.time()*1000)
midnight = datetime.now(ZoneInfo("America/Los_Angeles")).replace(hour=0, minute=0, second=0, microsecond=0)
start = int(midnight.timestamp()*1000)
end = int((midnight+timedelta(days=1)).timestamp()*1000)
record = dict(epoch="synthetic-epoch", projectId="synthetic", model="gemini-synthetic",
              armedAt=now, expiresAt=min(now+3600000,end), starts=0, sessions=[], submissions=[], dispatches=[])

def seed(**overrides):
    db.set(key,json.dumps({**record,**overrides}))

def call(op, value="", request="", client=db, day=start, day_end=end):
    return client.eval(script,1,key,record["epoch"],record["projectId"],record["model"],day_end,op,value,request,day)

assert call("start")==[-1,0]
seed()
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    results=list(pool.map(lambda _:call("start", client=fakeredis.FakeRedis(server=server)),range(12)))
assert sum(x==[1,0] for x in results)==3
assert call("start",client=fakeredis.FakeRedis(server=server))[0]==0
for session in ["s1","s2","s3"]:
    assert call("bind",session)==[1,0]
    for request in ["r1","r2","r3"]:
        assert call("submit",session,request)==[1,0]
        assert call("submit",session,request)==[1,0]
assert call("submit","s1","r4")[0]==0
assert call("submit","unknown","r1")==[-1,0]
seed()
with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
    results=list(pool.map(lambda _:call("dispatch","8000",client=fakeredis.FakeRedis(server=server)),range(12)))
assert sum(x==[1,0] for x in results)==6
assert call("dispatch","1")[0]==0
seed()
assert call("dispatch","25000")==[1,0]
assert call("dispatch","25000")==[1,0]
assert call("dispatch","1")[0]==0
seed(dispatches=[[now-61000,8000]]*6, armedAt=now-120000, expiresAt=min(now+3480000,end))
for _ in range(6):
    assert call("dispatch","8000")==[1,0]
assert call("dispatch","1")[0]==0
seed(dispatches=[[now-61000,49999],[now-61000,49999]],armedAt=now-120000, expiresAt=min(now+3480000,end))
assert call("dispatch","3")[0]==0
assert call("dispatch","2")==[1,0]
assert call("dispatch","1")[0]==0
seed(expiresAt=now-1)
assert call("start")==[-1,0]
seed(expiresAt=now+3600001)
assert call("start")==[-1,0]
seed()
assert call("start",day=start+86400000,day_end=end+86400000)==[-1,0]
db.delete(key)
assert call("dispatch","1")==[-1,0]
print("PASS actual Lua: concurrent starts/dispatches, distinct submissions/replay, restart, token and dispatch exhaustion, expiry/day rollover, missing state")
