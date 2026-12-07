/* eslint-disable @typescript-eslint/no-require-imports -- Integration tests load real TS services in isolated PostgreSQL. */
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  vm = require("node:vm"),
  ts = require("typescript");
const cache = {};
function load(name) {
  if (cache[name]) return cache[name];
  const exports = {};
  cache[name] = exports;
  const code = ts.transpileModule(
    fs.readFileSync(path.join(__dirname, "../src", name + ".ts"), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    },
  ).outputText;
  vm.runInNewContext(code, {
    exports,
    require: (id) =>
      id === "@/lib/auth"
        ? {}
        : id === "@/data/initialData"
          ? { INITIAL_BOARDS: [], INITIAL_DEPARTMENTS: [] }
          : id.startsWith("@/")
            ? load(id.slice(2))
            : require(id),
    process,
    globalThis,
    console,
    Date,
    URL,
    Buffer,
    Response,
    AbortSignal,
    crypto: require("node:crypto").webcrypto,
    setTimeout,
    fetch: (...args) => globalThis.aiTestFetch(...args),
  });
  return exports;
}


(async()=>{
 const {PGlite}=require(path.join(process.env.TEMP,'quanlycongviec-board-db-test/node_modules/@electric-sql/pglite'));
 const pg=new PGlite();let failNotification=false;
 const client={query:async(sql,args)=>{if(failNotification&&sql.includes('INSERT INTO notifications'))throw new Error('Injected notification failure');const r=args?await pg.query(sql,args):(await pg.exec(sql)).at(-1);return {...r,rowCount:/^\s*SELECT/i.test(sql)?r.rows.length:r.affectedRows??r.rows?.length??0};},release(){}};
 globalThis.__pgPool={connect:async()=>client,query:(...args)=>client.query(...args)};process.env.DATABASE_URL='postgres://isolated/responses';
 const db=load('lib/db'),store=load('lib/assignmentStore'),work=load('lib/workAssistant'),quick=load('lib/quickTasks');await db.createTables(client);
 const users=['Owner','A','B','Sender','Sponsor','Unrelated'].map((name,i)=>({id:name.toLowerCase(),name,role:i===0||i===5?'admin':'member',active:true}));
 for(const u of users)await client.query("INSERT INTO users(id,name,employee_code,password_hash,role,active) VALUES($1,$2,$1,'unused',$3,TRUE)",[u.id,u.name,u.role]);
 const [owner,a,b,sender,sponsor,outsider]=users;
 const task={id:'task-response',columnId:'todo',title:'TEST Thanh Tân responses',description:'',priority:'medium',tags:[],assignee:a.name,assignees:[a.name,b.name],sponsor:sponsor.name,subtasks:[],documents:[{id:'file',name:'inherited.txt',url:'/uploads/test.txt',type:'file'}],handoffs:[{id:'B2',stepCode:'B2',assignee:a.name,assignees:[a.name,b.name],startedAt:new Date().toISOString(),handedOffBy:sender.name,documents:[]}],createdAt:new Date().toISOString(),history:[]};
 const board={id:'department-board',kind:'department',departmentId:'',title:'TEST Thanh Tân',icon:'',description:'',columns:[{id:'todo',title:'Chờ xử lý'},{id:'done',title:'Hoàn thành'}],timelineSteps:[],tasks:[task]};
 await db.saveWorkspaceToDb([],[board],{actor:owner});let receipt=await store.readAssignment(client,'task',task.id);
 let actor=outsider;cache['lib/apiAuth']={requireUser:async()=>({user:actor})};const route=load('app/api/assignments/route');
 const post=body=>route.POST(new Request('http://test/api/assignments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'task',id:task.id,roundId:receipt.roundId,...body})}));
 assert.equal((await post({action:'reject',reason:'Not assigned'})).status,403,'Admin cannot respond for an assignee');
 actor=a;assert.equal((await post({action:'other'})).status,400);assert.equal((await post({action:'reject',reason:123})).status,400);assert.equal((await post({action:'reject',reason:' '})).status,400);
 await assert.rejects(work.respondToAssignment(a,'task',task.id,receipt.roundId,'reject','x'.repeat(1001)),e=>e.status===400);
 await assert.rejects(work.respondToAssignment(a,'task',task.id,'stale','reject','Busy'),e=>e.status===409);
 const reason='Đang xử lý việc khác, cần giao lại ngày mai.';assert.equal((await post({action:'reject',reason})).status,200);
 receipt=await store.readAssignment(client,'task',task.id);assert.ok(receipt.recipients.find(p=>p.id===a.id).rejectedAt);assert.equal(receipt.recipients.find(p=>p.id===a.id).rejectionReason,reason);assert.equal(receipt.recipients.find(p=>p.id===b.id).acceptedAt,null);
 let notifications=(await client.query("SELECT * FROM notifications WHERE task_id=$1",[task.id])).rows;
 assert.deepEqual(notifications.map(n=>n.recipient_user_id).sort(),[owner.id,b.id,sender.id,sponsor.id].sort());assert.ok(notifications.every(n=>n.type==='rejected'&&n.message.includes(reason)&&n.board_id===board.id));
 let saved=(await db.loadWorkspaceFromDb()).boards[0].tasks[0];assert.equal(saved.history.filter(h=>h.action==='rejected').length,1);assert.equal(saved.documents[0].id,'file');assert.ok(!saved.handoffs[0].acceptedAt);
 const stats=work.workStats((await work.loadAssistantSnapshot(a)).items,a.id);assert.equal(stats.pending,0);assert.equal(stats.rejected,1);
 await work.respondToAssignment(a,'task',task.id,receipt.roundId,'reject',reason);assert.equal((await client.query('SELECT * FROM notifications WHERE task_id=$1',[task.id])).rows.length,4);
 await assert.rejects(work.acceptAssignment(a,'task',task.id,receipt.roundId),e=>e.status===409);
 await work.acceptAssignment(b,'task',task.id,receipt.roundId);receipt=await store.readAssignment(client,'task',task.id);assert.equal(receipt.recipients.filter(p=>p.acceptedAt).length,1);assert.equal(receipt.recipients.filter(p=>p.rejectedAt).length,1);
 await assert.rejects(work.respondToAssignment(b,'task',task.id,receipt.roundId,'reject','Changed mind'),e=>e.status===409);
 await work.acceptAssignment(b,'task',task.id,receipt.roundId);assert.equal((await client.query('SELECT * FROM notifications WHERE task_id=$1',[task.id])).rows.length,8,'No duplicate notifications for retry');
 let ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks[0].title+=' updated';await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:owner,expectedRevision:ws.revision});assert.ok((await store.readAssignment(client,'task',task.id)).recipients.find(p=>p.id===a.id).rejectedAt,'Workspace rewrite preserves rejection');
 ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks[0].handoffs[0].completedAt=new Date().toISOString();ws.boards[0].tasks[0].handoffs.push({...task.handoffs[0],id:'B3',stepCode:'B3'});await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:owner,expectedRevision:ws.revision});let round3=await store.readAssignment(client,'task',task.id);assert.notEqual(round3.roundId,receipt.roundId);assert.ok(round3.recipients.every(p=>!p.acceptedAt&&!p.rejectedAt),'Reassignment starts a clean response round');
 failNotification=true;await assert.rejects(work.respondToAssignment(a,'task',task.id,round3.roundId,'reject','Test rollback'));failNotification=false;assert.ok((await store.readAssignment(client,'task',task.id)).recipients.every(p=>!p.rejectedAt),'Notification failure rolls back response atomically');
 await quick.createQuickTask(owner,{id:'quick-response',title:'TEST Thanh Tân quick response',assigneeIds:[a.id,b.id]});const qr=await store.readAssignment(client,'quick','quick-response');await work.respondToAssignment(a,'quick','quick-response',qr.roundId,'reject',reason);assert.ok((await store.readAssignment(client,'quick','quick-response')).recipients.find(p=>p.id===a.id).rejectedAt);assert.equal((await client.query("SELECT * FROM notifications WHERE task_id='quick-response' AND type='rejected'")).rows.length,2);
 ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks[0].columnId='done';await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:owner,expectedRevision:ws.revision});await assert.rejects(work.respondToAssignment(a,'task',task.id,round3.roundId,'reject','Done'),e=>e.status===409);
 console.log('PASS: recipient-only accept/reject, reason validation, stale/completed guards, independent decisions, history/files, AI pending, exact related notifications, idempotency, reassignment, atomic rollback, quick tasks');await pg.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
