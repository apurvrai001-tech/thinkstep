"""Synthetic atomic production initialization; no network or credentials."""
import concurrent.futures
import json
import time
from pathlib import Path
import fakeredis

script = Path(__file__).with_name('production-ledger-initialize.lua').read_text()
server = fakeredis.FakeServer()
db = fakeredis.FakeRedis(server=server)
keys = ['thinkstep:staging15b1:{v1}:project-' + str(i) for i in range(4)]
now = int(time.time()*1000)
evidence = dict(epoch='synthetic_epoch_01', projectId='synthetic', model='gemini-synthetic',
                baseline=0, custodyQuietResetVerified=True, dayStart=now-3600000,
                dayEnd=now+82800000, quietSince=now-3600000, verifiedAt=now-1000)
def run(client=db, **changes):
    return client.eval(script, 4, *keys, json.dumps({**evidence, **changes}))
for changes in [dict(baseline=1), dict(custodyQuietResetVerified=False), dict(dayEnd=now-1)]:
    assert run(**changes) == [-1,0]
    assert all(db.get(k) is None for k in keys)
for key in keys:
    db.set(key, 'existing')
    assert run() == [-1,0] and db.get(key) == b'existing'
    db.delete(key)
historical = 'thinkstep:staging15b1:{v1}:historical-acceptance'
db.set(historical,'179')
with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    results=list(pool.map(lambda _:run(fakeredis.FakeRedis(server=server)),range(8)))
assert sum(r[0] == 1 for r in results) == 1
assert sum(r[0] == -1 for r in results) == 7
assert db.get(historical) == b'179'
assert all(db.get(k) is None for k in keys[:3])
assert json.loads(db.get(keys[3]))['expected'] == [0,0,0]
print('PASS: rejection, existing-state preservation, single atomic initialization, historical isolation')
