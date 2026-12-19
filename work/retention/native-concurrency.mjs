// Local-only native retention verification. Never loads dotenv or hosted URLs.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import pg from 'pg'

assert.equal(process.env.THINKSTEP_RETENTION_NATIVE_TEST,'1','Explicit local native-test opt-in required')
const image='postgres:17.12-bookworm'
execFileSync('docker',['image','inspect',image],{stdio:'ignore'}) // No pull or new software.
const password=randomBytes(32).toString('hex')
const dockerEnv={PATH:process.env.PATH,HOME:process.env.HOME,POSTGRES_PASSWORD:password}
const clients=[]
let container
const passed=[]
const report=name=>{passed.push(name);console.log(JSON.stringify({check:name,status:'PASS'}))}
try {
 container=execFileSync('docker',['run','--detach','--rm','--pull=never','--label','thinkstep.retention-test=task19b1',
   '--publish','127.0.0.1::5432','--env','POSTGRES_PASSWORD','--env','POSTGRES_USER=ts19b1_admin',
   '--env','POSTGRES_DB=thinkstep_retention_19b1',image],{env:dockerEnv,encoding:'utf8'}).trim()
 const mapping=execFileSync('docker',['port',container,'5432/tcp'],{encoding:'utf8'}).trim()
 assert.match(mapping,/^127\.0\.0\.1:\d+$/)
 const port=Number(mapping.split(':')[1])
 let ready=false
 for(let i=0;i<30;i++) {
   try {execFileSync('docker',['exec',container,'pg_isready','-h','127.0.0.1','-U','ts19b1_admin','-d','thinkstep_retention_19b1'],{stdio:'ignore'});ready=true;break}
   catch {await pause(500)}
 }
 assert(ready,'Local PostgreSQL readiness failed')
 async function connect(user='ts19b1_admin',secret=password) {
   const c=new pg.Client({host:'127.0.0.1',port,database:'thinkstep_retention_19b1',user,password:secret,
     ssl:false,connectionTimeoutMillis:3000,query_timeout:5000})
   c.on('error',()=>{})
   await c.connect();clients.push(c)
   await c.query("SET statement_timeout='3s'")
   return c
 }
 const admin=await connect()
 assert.equal((await admin.query('SHOW server_version_num')).rows[0].server_version_num,'170012')
 for(const file of ['../schema-first/postgres/task11/001_up.sql','../schema-first/postgres/task14/002_up.sql']) {
   await admin.query(readFileSync(new URL(file,import.meta.url),'utf8'))
 }
 const credentials={}
 for(const [login,role] of [['thinkstep11_retention_login','thinkstep11_retention'],['thinkstep11_runtime_login','thinkstep11_runtime']]) {
   const p=randomBytes(32).toString('hex');credentials[login]=p
   await admin.query(`CREATE ROLE ${login} LOGIN PASSWORD '${p}'`)
   await admin.query(`GRANT ${role} TO ${login} WITH INHERIT TRUE, SET FALSE, ADMIN FALSE`)
 }
 const worker1=await connect('thinkstep11_retention_login',credentials.thinkstep11_retention_login)
 const worker2=await connect('thinkstep11_retention_login',credentials.thinkstep11_retention_login)
 const holder=await connect()
 const runtime=await connect('thinkstep11_runtime_login',credentials.thinkstep11_runtime_login)
 const concept=(await admin.query("INSERT INTO thinkstep_candidate.learning_concepts(slug,title) VALUES ('retention-native','Synthetic retention fixture') RETURNING concept_id")).rows[0].concept_id
 await admin.query("INSERT INTO thinkstep_candidate.concept_versions(concept_id,version_number,principles,content_sha256) VALUES($1,1,'[]',$2)",[concept,randomBytes(32)])
 const exercise=(await admin.query("INSERT INTO thinkstep_candidate.exercise_versions(concept_id,concept_version,exercise_key,version_number,prompt,values,target) VALUES($1,1,'retention-native',1,'Synthetic fixture',ARRAY[3,8,12,17,23,31,38,42,56],31) RETURNING exercise_version_id",[concept])).rows[0].exercise_version_id
 await admin.query("INSERT INTO thinkstep_candidate.exercise_solutions(exercise_version_id,solution_key_version,validated_sha256,validator_version,solution_nonce,solution_ciphertext) VALUES($1,'synthetic',$2,'synthetic',$3,$4)",[exercise,randomBytes(32),randomBytes(12),randomBytes(32)])
 async function session(expired,offset=0) {
   return (await admin.query(`INSERT INTO thinkstep_candidate.tutor_sessions(exercise_version_id,capability_digest,policy_version,created_at,expires_at)
     VALUES($1,$2,'synthetic',clock_timestamp()-interval '20 minutes',
       clock_timestamp()+$3::integer*interval '1 second') RETURNING session_id`,[exercise,randomBytes(32),expired?-600+offset:300])).rows[0].session_id
 }
 const live=await session(false)
 const exists=async id=>(await admin.query('SELECT EXISTS(SELECT FROM thinkstep_candidate.tutor_sessions WHERE session_id=$1) AS present',[id])).rows[0].present
 const purge=async(c,n)=>(await c.query('SELECT thinkstep_candidate.purge_expired($1) AS n',[n])).rows[0].n

 const locked=await session(true),next=await session(true,1)
 await holder.query('BEGIN');await holder.query('SELECT session_id FROM thinkstep_candidate.tutor_sessions WHERE session_id=$1 FOR UPDATE',[locked])
 assert.equal(await purge(worker1,1),1)
 assert(await exists(locked));assert.equal(await exists(next),false);assert(await exists(live))
 assert.equal(await purge(worker2,1),0) // Locked-only backlog is NOT an empty backlog.
 await holder.query('ROLLBACK')
 assert.equal(await purge(worker1,1),1);assert.equal(await purge(worker1,1),0)
 report('locked oldest skipped; active row protected; locked-only zero and later drain')

 const ids=[];for(let i=0;i<5;i++)ids.push(await session(true,i))
 await worker1.query('BEGIN')
 assert.equal(await purge(worker1,2),2) // Keep its row locks/deletes uncommitted.
 assert.equal(await purge(worker2,2),2) // Independent transaction must skip those locks.
 assert.equal(await exists(ids[0]),true);assert.equal(await exists(ids[1]),true)
 assert.equal(await exists(ids[2]),false);assert.equal(await exists(ids[3]),false);assert(await exists(ids[4]))
 await worker1.query('COMMIT')
 assert.equal(await purge(worker2,2),1);assert.equal(await purge(worker1,2),0)
 assert(await exists(live))
 report('overlapping cleanup workers delete disjoint bounded batches without blocking')

 const retry=await session(true)
 await worker1.query('BEGIN');assert.equal(await purge(worker1,1),1)
 assert.equal(await purge(worker2,1),0)
 await worker1.query('ROLLBACK')
 assert(await exists(retry));assert.equal(await purge(worker2,1),1);assert.equal(await purge(worker2,1),0)
 report('rolled-back cleanup remains recoverable and repeated drain is idempotent')

 const sql=readFileSync(new URL('./cleanup.sql',import.meta.url),'utf8')
 await assert.rejects(admin.query(sql),e=>e.code==='42501');await admin.query('ROLLBACK')
 await session(true)
 const first=await worker1.query(sql),again=await worker2.query(sql)
 assert.equal(first.find(r=>r.rows?.[0]?.deleted_sessions!==undefined).rows[0].deleted_sessions,1)
 assert.equal(again.find(r=>r.rows?.[0]?.deleted_sessions!==undefined).rows[0].deleted_sessions,0)
 assert(await exists(live))
 report('prepared cleanup transaction enforces dedicated identity and repeated execution')

 await assert.rejects(runtime.query('SELECT thinkstep_candidate.purge_expired(1)'),e=>e.code==='42501')
 await assert.rejects(worker1.query('SELECT session_id FROM thinkstep_candidate.tutor_sessions'),e=>e.code==='42501')
 await assert.rejects(worker1.query('SELECT thinkstep_candidate.start_run(NULL,NULL,NULL)'),e=>e.code==='42501')
 await assert.rejects(admin.query('DELETE FROM thinkstep_candidate.tutor_sessions WHERE session_id=$1',[live]),e=>e.code==='55000')
 assert(await exists(live))
 report('runtime/retention separation and unexpired-delete guard')
 const preflight=readFileSync(new URL('./check-connection.sql',import.meta.url),'utf8')
 await assert.rejects(admin.query(preflight),e=>e.code==='42501');await admin.query('ROLLBACK')
 const checked=await worker1.query(preflight)
 assert.equal(checked.find(r=>r.rows?.[0]?.status).rows[0].status,'Retention connection preflight passed')
 report('read-only connection preflight accepts restricted login and rejects admin')
 console.log(JSON.stringify({nativeRetention:'PASS',postgres:'17.12',checks:passed.length,hostedConnections:0}))
} catch(e) {
 console.log(JSON.stringify({nativeRetention:'FAIL',code:/^[0-9A-Z]{5}$/.test(e?.code??'')?e.code:'local_check_failed'}))
 process.exitCode=1
} finally {
 await Promise.allSettled(clients.map(async c=>{try{await c.query('ROLLBACK')}catch{}await c.end()}))
 if(container)execFileSync('docker',['stop',container],{stdio:'ignore',timeout:15000})
}
