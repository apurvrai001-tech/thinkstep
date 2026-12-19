"""Synthetic-only transaction check. No hosted client."""
import json
import time
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from unittest.mock import patch
import fakeredis

root=Path(__file__).resolve().parents[1]
script=(root/"work/owner-ledger-renewal.lua").read_text()
guard=(root/"lib/server/admission/acceptance.ts").read_text().split("export const acceptanceScript = `",1)[1].split("`",1)[0]
db=fakeredis.FakeRedis()
now=int(time.time()*1000)
midnight=datetime.now(ZoneInfo("America/Los_Angeles")).replace(hour=0,minute=0,second=0,microsecond=0)
start=int(midnight.timestamp()*1000)
end=int((midnight+timedelta(days=1)).timestamp()*1000)
keys=["thinkstep:staging15b1:{v1}:synthetic-renew-"+str(i) for i in range(8)]
evidence=dict(epoch="synthetic_renew_epoch",projectId="synthetic-project",model="gemini-synthetic",
  dayStart=start,dayEnd=end,verifiedAt=now-600000,observedAt=now,quietSince=now-300000,
  previousExpiry=now-600000,projectDaily=163,appDaily=3,carriedStarts=1,carriedSubmissions=2,
  carriedDispatches=3,carriedInputTokens=16770)
assert evidence["previousExpiry"]>=start
def renew(**changes):
    return db.eval(script,len(keys),*keys,json.dumps({**evidence,**changes}))
assert renew()==[-1,0]
for i,count in [(2,163),(6,3)]:
    db.psetex(keys[i],end-now,json.dumps([[end,count]]))
old_project,old_app=db.get(keys[2]),db.get(keys[6])
assert renew(projectDaily=160)==[-1,0]
assert renew(appDaily=2)==[-1,0]
assert renew(carriedDispatches=2)==[-1,0]
assert renew()[0]==1
assert renew()==[-1,0]
assert db.get(keys[2])==old_project and db.get(keys[6])==old_app
record=json.loads(db.get(keys[7]))
assert record["starts"]==1 and len(record["submissions"])==2 and len(record["dispatches"])==3
assert sum(row[1] for row in record["dispatches"])==16770
ledger=json.loads(db.get(keys[3]))
def op(operation,value="",request=""):
    return db.eval(guard,1,keys[7],evidence["epoch"],evidence["projectId"],evidence["model"],end,operation,value,request,start)
with patch("time.time",return_value=(ledger["expected"][0]+1000)/1000):
    for session in ("new-1","new-2"):
        assert op("start")==[1,0]
        assert op("bind",session)==[1,0]
    assert op("start")[0]==0
    for i in range(7):
        assert op("submit","new-1",str(i))==[1,0]
    assert op("submit","new-1","another")[0]==0
    for _ in range(6):
        assert op("dispatch","1000")==[1,0]
    assert op("dispatch","1000")[0]==0
with patch("time.time",return_value=(ledger["expected"][0]+62000)/1000):
    for _ in range(3):
        assert op("dispatch","1000")==[1,0]
    assert op("dispatch","1000")[0]==0
assert db.get(keys[2])==old_project and db.get(keys[6])==old_app
print("PASS: preserves daily cells and cumulative usage; only 2 starts, 7 unique submissions and 9 dispatches remain; duplicate renewal denied")
