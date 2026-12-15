// Run from repo root with pg and a disposable local PostgreSQL cluster (Unix socket only).
const {Client}=require('pg'), assert=require('node:assert/strict'), fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const socket=process.argv[2];
assert(socket?.startsWith('/'));
const db='claim_test_'+Date.now();
async function connect(database=db){
  const c=new Client({host:socket,port:54882,user:require('node:os').userInfo().username,database});
  await c.connect(); return c;
}
async function run(){
 const admin=await connect('postgres');
 const clients=[];
 try{
  await admin.query('create database '+db);
  const c=await connect();clients.push(c);
  const b=await connect();clients.push(b);
  const sql=async(q,p)=> (await c.query(q,p)).rows;
  const scalar=async(q,p)=>Object.values((await sql(q,p))[0])[0];
  await sql(read('tests/smart-week/fixture.sql'));
  const eligibility=read('v376_portal_sup_assign_2026-11-14.sql');
  await sql(eligibility.slice(eligibility.indexOf('create or replace function private.v376_assignable'),eligibility.indexOf('revoke all')));
  const base=read('v482_smart_timetable_2026-12-12.sql');
  await sql(base.slice(0,base.indexOf('revoke all')));
  const prior=read('v482c_saturday_days_2026-12-12.sql');
  await sql(prior.slice(0,prior.indexOf('revoke all')));
  await sql('insert into private.tt482_requests(assignment_id,owner_id,requester) values(uid(31),uid(10),uid(13))');
  await sql(read('v489_smart_week_claim.sql'));
  const rpc=async(client,n,action='get',data={},phone='fixture')=>
    (await client.query('select teacher_portal_smart_week($1,$2,$3,$4) as result',[String(n),phone,action,data])).rows[0].result;
  const snapshot=async(n,id)=>{
    const d=await rpc(c,n), a=d.options.find(x=>x.assignment_id===id);
    return {revision:d.revision,assignment:id,school:a.school_id,claim_version:a.claim_version};
  };
  const id=await scalar('select uid(30)'), other=await scalar('select uid(31)');
  const a=await snapshot(11,id);
  const claim=(n,data,client=c)=>rpc(client,n,'claim',data);
  assert.equal((await rpc(c,11,'claim',a,'invalid')).ok,false);
  await assert.rejects(rpc(c,11,'request',a),/حدّث البوابة/);
  await sql('update terms set is_active=false');
  await assert.rejects(claim(11,a),/الترم الساري/);
  await sql("update terms set is_active=true;insert into teacher_long_leaves values(uid(11),uid(1),'renewed')");
  await assert.rejects(claim(11,a),/التعديل مغلق/);
  await sql("delete from teacher_long_leaves where teacher_id=uid(11)");
  await assert.rejects(claim(11,{...a,claim_version:null}),/تغيّر/);
  console.log('OK inactive term, renewed leave, missing snapshot');
  await sql('alter table audit_log add constraint force_failure check(false)');
  await assert.rejects(claim(11,a),/force_failure/);
  assert(await scalar('select teacher_id=uid(10) from teaching_assignments where id=uid(30)'));
  assert.equal(await scalar('select count(*)::int from teacher_timetable_slots'),3);
  await sql('alter table audit_log drop constraint force_failure');
  const success=await claim(11,a);
  assert(success.ok);
  assert(await scalar('select teacher_id=uid(11) and class_id=uid(20) and subject_id=uid(5) and weekly_periods=4 from teaching_assignments where id=$1',[success.assignment_id]));
  await assert.rejects(claim(11,a),/تغيّر/);
  assert(await scalar('select count(*)=2 and bool_and(teacher_id=uid(10) and assignment_id in(uid(31),uid(32))) from teacher_timetable_slots'));
  assert(await scalar('select count(*)=1 and bool_and(assignment_id=uid(31)) from private.tt482_requests'));
  console.log('OK identity, legacy, rollback, transfer, repeat, slots, unrelated pending');
  await sql("insert into teacher_school_assignments values(uid(12),uid(3),uid(2),true,true),(uid(12),uid(4),uid(2),true,false);insert into delegations values(uid(12),uid(3),uid(4),true,current_date-1,current_date,'partial')");
  const outside=await snapshot(12,await scalar('select uid(32)'));
  await sql('update delegations set end_date=current_date-1;update teacher_school_assignments set is_home_school=true where school_id=uid(4)');
  await assert.rejects(claim(12,outside),/خارج نطاق/);
  await sql('update delegations set end_date=current_date;update teacher_school_assignments set is_home_school=false where school_id=uid(4)');
  assert((await claim(12,outside)).ok);
  const stale=await snapshot(11,other);
  await sql('update teaching_assignments set teacher_id=uid(13) where id=uid(31)');
  await assert.rejects(claim(11,stale),/تغيّر/);
  await sql('update teaching_assignments set teacher_id=uid(10) where id=uid(31)');
  console.log('OK expired scope, valid delegation, changed owner');
  const x=await snapshot(11,other),y=await snapshot(12,other);
  await sql('begin');
  assert((await claim(11,x)).ok);
  const loser=assert.rejects(claim(12,y,b),/تغيّر/);
  let waiting=false;
  for(let i=0;i<100&&!waiting;i++){
    waiting=await scalar('select pg_backend_pid()=any(pg_blocking_pids($1))',[b.processID]);
    if(!waiting)await new Promise(resolve=>setTimeout(resolve,10));
  }
  await sql('commit');await loser;assert(waiting);
  assert(await scalar('select count(*)=1 and bool_and(teacher_id=uid(11)) from teaching_assignments where class_id=uid(21)'));
  assert(await scalar('select not exists(select 1 from private.tt482_requests)'));
  assert(await scalar("select count(*)=3 and bool_and(action='smart_week_claim') from audit_log"));
  console.log('OK blocked concurrent session, single winner and audit');
 }finally{
  for(const c of clients)await c.end();
  await admin.query('drop database if exists '+db);await admin.end();
 }
}
run().catch(e=>{console.error(e);process.exitCode=1});
