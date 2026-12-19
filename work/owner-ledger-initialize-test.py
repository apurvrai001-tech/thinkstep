"""Isolated synthetic check of the proposed initializer. No network."""
import concurrent.futures
import json
import re
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
import fakeredis

script = Path(__file__).with_name("owner-ledger-initialize.lua").read_text()
server = fakeredis.FakeServer()
db = fakeredis.FakeRedis(server=server)
keys = ["thinkstep:staging15b1:{v1}:synthetic-" + str(i) for i in range(8)]
now = int(time.time()*1000)
midnight = datetime.now(ZoneInfo("America/Los_Angeles")).replace(hour=0, minute=0, second=0, microsecond=0)
start = int(midnight.timestamp()*1000)
end = int((midnight+timedelta(days=1)).timestamp()*1000)
evidence = dict(epoch="synthetic_epoch_01", projectId="synthetic-project", model="gemini-synthetic",
                dayStart=start, dayEnd=end, verifiedAt=now-600000, observedAt=now,
                quietSince=now-300000, baselineRpd=160)
# The fixture clock must be beyond the quiet interval in the current Pacific day.
assert evidence["quietSince"] >= start
def run(client=db, **changes):
    return client.eval(script,len(keys),*keys,json.dumps({**evidence,**changes}))
for changes in [dict(baselineRpd=0),dict(baselineRpd=389),dict(quietSince=now-1000),dict(dayEnd=now-1)]:
    assert run(**changes)==[-1,0]
    assert all(db.get(k) is None for k in keys)
db.set(keys[4],"existing")
assert run()==[-1,0] and db.get(keys[4])==b"existing"
db.delete(keys[4])
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(lambda _:run(fakeredis.FakeRedis(server=server)),range(8)))
assert sum(x[0]==1 for x in results)==1
assert sum(x[0]==-1 for x in results)==7
assert json.loads(db.get(keys[2]))==[[end,160]]
ledger=json.loads(db.get(keys[3]))
acceptance=json.loads(db.get(keys[7]))
minute_expiry=ledger["expected"][0]
assert ledger["expected"]==[minute_expiry,minute_expiry,end]
assert json.loads(db.get(keys[0]))==[[minute_expiry,12]]
assert json.loads(db.get(keys[1]))==[[minute_expiry,200000]]
assert acceptance["expiresAt"]==ledger["validUntil"]<=min(now+3600100,end)
assert acceptance["starts"]==0 and not acceptance["sessions"] and not acceptance["dispatches"]
assert run()==[-1,0]
assert all(db.get(keys[i]) is None for i in (4,5,6))
print("PASS: exact baseline, common expiry, concurrent single initialization, no overwrite, invalid evidence denied")

root=Path(__file__).resolve().parents[1]
atomic=(root/"lib/server/admission/atomic.ts").read_text().split("export const admissionScript = `",1)[1].split("`;",1)[0]
source=(root/"lib/server/admission/project-quota.ts").read_text()
parts=re.search(r"export const projectQuotaScript = `(.*?)` \+ admissionScript.replace\('return \{1, 0\}', `(.*?)`\)",source,re.S)
assert parts
project_script=parts[1]+atomic.replace("return {1, 0}",parts[2])
acceptance_script=(root/"lib/server/admission/acceptance.ts").read_text().split("export const acceptanceScript = `",1)[1].split("`",1)[0]
args=[evidence["epoch"],evidence["projectId"],evidence["model"],end,"start","","",start]
assert db.eval(acceptance_script,1,keys[7],*args)==[1,0]
args[4]="dispatch";args[5]="1000"
assert db.eval(acceptance_script,1,keys[7],*args)==[1,0]
windows=[dict(kind="rolling",limit=12,units=1,window=60000,bucket=5000),
         dict(kind="rolling",limit=200000,units=1000,window=60000,bucket=5000),
         dict(kind="daily",limit=400,units=1,start=start,endAt=end)]
project_args=[json.dumps(windows),evidence["epoch"],json.dumps([evidence["projectId"],evidence["model"]])]
assert db.eval(project_script,4,*keys[:4],*project_args)[0]==0
assert json.loads(db.get(keys[2]))==[[end,160]]
from unittest.mock import patch
with patch("time.time",return_value=(minute_expiry+1000)/1000):
    assert db.eval(project_script,4,*keys[:4],*project_args)==[1,0]
    assert json.loads(db.get(keys[2]))==[[end,161]]
print("PASS: actual guards deny warm-up minute, then retain and increment prior daily debit")
