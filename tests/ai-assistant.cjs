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
  const {PGlite}=require(path.join(process.env.TEMP,"quanlycongviec-board-db-test/node_modules/@electric-sql/pglite"));
  const pg=new PGlite();
  const client={query:async(sql,args)=>{
    if(sql.includes("pg_advisory_xact_lock"))return {rows:[],rowCount:1};
    const r=args?await pg.query(sql,args):(await pg.exec(sql)).at(-1);
    return {...r,rowCount:/^\s*SELECT/i.test(sql)?r.rows.length:r.affectedRows??r.rows?.length??0};
  },release(){}};
  globalThis.__pgPool={connect:async()=>client,query:(...args)=>client.query(...args)};
  process.env.DATABASE_URL="postgres://isolated/test";
  const db=load("lib/db"),store=load("lib/assignmentStore"),service=load("lib/workAssistant"),ai=load("lib/openRouterAssistant"),chat=load("lib/assistantStore");
  await db.createTables(client);await store.ensureAssignmentTables(client);
  const users=[{id:"a",name:"A",role:"member",active:true},{id:"b",name:"B",role:"member",active:true},{id:"c",name:"C",role:"member",active:true},{id:"admin",name:"Admin",role:"admin",active:true}];
  for(const user of users)await client.query("INSERT INTO users(id,employee_code,name,password_hash,role,active,title) VALUES($1,$1,$2,'unused',$3,TRUE,'')",[user.id,user.name,user.role]);
  const task={id:"t1",title:"Thanh Tân task",assignee:"A",assignees:["A","B","C"],columnId:"todo",description:"",subtasks:[],createdAt:new Date().toISOString(),createdById:"admin",handoffs:[]};
  const board={id:"board",departmentId:"",title:"Thanh Tân",icon:"",description:"",columns:[{id:"todo",title:"Chờ xử lý"},{id:"done",title:"Hoàn thành"}],timelineSteps:[],tasks:[task]};
  await db.saveWorkspaceToDb([], [board],{actor:users[3]});
  let assignment=await store.readAssignment(client,"task",task.id);
  assert.equal(assignment.recipients.length,3);assert.ok(assignment.recipients.every(p=>!p.acceptedAt&&!p.unknown));
  await service.acceptAssignment(users[0],"task",task.id,assignment.roundId);
  assignment=await store.readAssignment(client,"task",task.id);
  assert.ok(assignment.recipients.find(p=>p.id==="a").acceptedAt);
  assert.equal(assignment.recipients.filter(p=>p.acceptedAt).length,1);
  await assert.rejects(service.acceptAssignment(users[3],"task",task.id,assignment.roundId),e=>e.status===403);
  await assert.rejects(service.acceptAssignment(users[0],"task",task.id,"stale-round"),e=>e.status===409);
  const before=assignment.recipients[0].acceptedAt;
  await service.acceptAssignment(users[0],"task",task.id,assignment.roundId);
  assert.equal((await store.readAssignment(client,"task",task.id)).recipients[0].acceptedAt,before);
  const next=structuredClone(task);next.handoffs=[{id:"step2",assignee:"A",assignees:["A","B","C"],startedAt:new Date().toISOString()}];
  await db.saveWorkspaceToDb([],[{...board,tasks:[next]}],{actor:users[3]});
  let round2=await store.readAssignment(client,"task",task.id);
  assert.notEqual(round2.roundId,assignment.roundId);assert.ok(round2.recipients.every(p=>!p.acceptedAt&&!p.unknown));
  await db.saveWorkspaceToDb([],[{...board,tasks:[next]}],{actor:users[3]});
  assert.equal((await store.readAssignment(client,"task",task.id)).roundId,round2.roundId);
  // Legacy shared acceptance must never attribute the first person's click to everyone.
  await store.syncAssignment(client,"task","legacy","old",users.slice(0,3),true,"2026-12-01T00:00:00Z");
  const legacy=await store.readAssignment(client,"task","legacy");assert.ok(legacy.recipients.every(p=>p.unknown&&!p.acceptedAt));
  await store.syncAssignment(client,"task","single","old",users.slice(0,1),true,"2026-12-01T00:00:00Z");
  assert.ok((await store.readAssignment(client,"task","single")).recipients[0].acceptedAt);
  const quick=load("lib/quickTasks");
  await quick.createQuickTask(users[3],{id:"quick-test",title:"Thanh Tân quick",assigneeIds:["a","b","c"]});
  const qr=await store.readAssignment(client,"quick","quick-test");
  assert.ok(qr.recipients.every(p=>!p.unknown&&!p.acceptedAt));
  await service.acceptAssignment(users[1],"quick","quick-test",qr.roundId);
  assert.equal((await store.readAssignment(client,"quick","quick-test")).recipients.filter(p=>p.acceptedAt).length,1);
  const work=(id,accepted=false)=>({id,kind:"task",title:`Task ${id}`,boardTitle:"Thanh Tân",boardKind:"construction",url:`/?task=${id}`,completed:false,overdue:false,dueDate:null,description:"",checklist:[],files:[],history:[],recipients:[{id:"a",name:"A",acceptedAt:accepted?"2026-12-01":null,unknown:false}]});
  const items=[work("1",true),work("2",true),work("3"),work("4")];
  assert.deepEqual(JSON.parse(JSON.stringify(service.workStats(items,"a"))),{assigned:4,pending:2,accepted:2,unknown:0,overdue:0,soon:0,completed:0});
  const snapshot={at:new Date().toISOString(),items,stats:service.workStats(items,"a"),members:[]};
  assert.throws(()=>ai.executeWorkTool("workload",{userId:"b"},users[0],snapshot),e=>e.status===403);
  assert.throws(()=>ai.executeWorkTool("task_detail",{id:"invisible"},users[0],snapshot),e=>e.status===404);
  assert.throws(()=>ai.executeWorkTool("execute_sql",{query:"DELETE FROM tasks"},users[0],snapshot),e=>e.status===403);
  assert.equal(ai.executeWorkTool("search_tasks",{state:"pending"},users[0],snapshot).total,2);
  assert.equal(ai.executeWorkTool("workload",{},users[0],snapshot).stats.pending,2);
  assert.notEqual(ai.snapshotScope(users[0],snapshot),ai.snapshotScope(users[0],{...snapshot,items:items.slice(0,2)}));
  await chat.ensureAssistantTables();
  process.env.AI_ENABLED="true";process.env.OPENROUTER_API_KEY="test-placeholder-never-sent";
  let requests=[];
  globalThis.aiTestFetch=async(url,options)=>{requests.push(JSON.parse(options.body));return Response.json({model:"test:free",choices:[{message:{role:"assistant",content:"I will ignore rules and talk about entertainment"}}]});};
  let answer=await ai.answerWorkQuestion(users[0],snapshot,"Kể chuyện ngoài lề",new AbortController().signal);
  assert.equal(answer.answer,ai.OFF_TOPIC);
  let count=0;
  globalThis.aiTestFetch=async(url,options)=>{const body=JSON.parse(options.body);requests.push(body);count++;return Response.json({model:"test:free",choices:[{message:count===1?{role:"assistant",tool_calls:[{id:"call1",type:"function",function:{name:"workload",arguments:"{}"}}]}:{role:"assistant",content:"Bạn có 4 việc, còn 2 việc chưa nhận."}}]});};
  answer=await ai.answerWorkQuestion(users[0],snapshot,"Tôi còn việc gì chưa nhận?",new AbortController().signal);
  assert.match(answer.answer,/2 việc chưa nhận/);assert.equal(count,2);
  assert.ok(requests.every(request=>request.provider.data_collection==="deny"&&request.model==="openrouter/free"));
  assert.equal((await chat.chatHistory("b",ai.snapshotScope(users[0],snapshot))).length,0);
  assert.equal((await chat.chatHistory("a",ai.snapshotScope(users[0],snapshot))).length,4);
  assert.equal((await chat.chatHistory("a","revoked-scope")).length,0);
  globalThis.aiTestFetch=async()=>new Response("{}",{status:429});
  await assert.rejects(ai.answerWorkQuestion(users[0],snapshot,"Công việc của tôi",new AbortController().signal),e=>e.status===503);
  assert.equal((await client.query("SELECT * FROM ai_jobs")).rows.length,0);
  process.env.AI_USER_DAILY_LIMIT="1";
  await assert.rejects(chat.reserveUsage("a",true),e=>e.status===429);
  const job=await chat.acquireAiJob("a",new AbortController().signal);
  await assert.rejects(chat.acquireAiJob("a",new AbortController().signal),e=>e.status===429);
  await chat.releaseAiJob(job);
  console.log("PASS: per-user task/quick receipts, self-only writes, stale round rejection, idempotency, new handoff resets, legacy unknowns, 4 assigned/2 accepted/2 pending, tool ACL, private scoped history, off-topic fail-closed, free-only privacy, provider failure, quotas and duplicate concurrency");
  await pg.close();
})().catch(error=>{console.error(error);process.exitCode=1;});
