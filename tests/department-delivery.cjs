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
    const result=args?await pg.query(sql,args):(await pg.exec(sql)).at(-1);
    return {...result,rowCount:/^\s*SELECT/i.test(sql)?result.rows.length:result.affectedRows??result.rows?.length??0};
  },release(){}};
  globalThis.__pgPool={connect:async()=>client,query:(...args)=>client.query(...args)};
  process.env.DATABASE_URL="postgres://isolated/department-delivery";
  const db=load("lib/db"),assignmentStore=load("lib/assignmentStore"),work=load("lib/workAssistant"),groups=load("lib/boardGroups");
  await db.createTables(client);
  await client.query("INSERT INTO departments(id,name,icon,color) VALUES('management','Ban Giám Đốc','','blue'),('finance','Tài chính','','blue'),('sales','Sale Marketing','','blue')");
  const admin={id:"admin",name:"Creator",role:"admin",active:true,departmentId:"management"};
  const member={id:"member",name:"Receiver",role:"member",active:true,departmentId:"finance"};
  const outsider={id:"outsider",name:"Unrelated",role:"member",active:true,departmentId:"management"};
  for(const user of [admin,member,outsider])await client.query("INSERT INTO users(id,name,employee_code,password_hash,role,active,department_id) VALUES($1,$2,$1,'unused',$3,TRUE,$4)",[user.id,user.name,user.role,user.departmentId]);
  let actor=member;
  cache["lib/apiAuth"]={requireUser:async()=>({user:actor})};
  const route=load("app/api/workspace/route");
  const board=(id,departmentId)=>({id,kind:"department",departmentId,title:`TEST Thanh Tân ${id}`,icon:"",description:"",columns:[{id:"todo",title:"Chờ xử lý"},{id:"done",title:"Hoàn thành"}],timelineSteps:[],tasks:[]});
  const original=[board("finance-board","finance"),board("sales-board","sales")];
  await db.saveWorkspaceToDb([],original,{actor:admin});
  const cached=await (await route.GET()).json();
  assert.equal(groups.groupBoards(cached.boards,"department",cached.departments).length,2);
  const management=board("management-board","management");
  management.tasks=[{id:"department-task",columnId:"todo",title:"TEST Thanh Tân nhận việc phòng ban",description:"",priority:"medium",tags:[],subtasks:[],createdAt:new Date().toISOString(),assignee:member.name,assignees:[member.name]}];
  await db.saveWorkspaceToDb([], [...original,management],{actor:admin});
  const fresh=await (await route.GET()).json();
  assert.equal(groups.groupBoards(fresh.boards,"department",fresh.departments).length,3);
  assert.equal(fresh.boards.find(board=>board.id===management.id).tasks[0].id,"department-task");
  // The recipient need not belong to the board's responsible department.
  assert.notEqual(member.departmentId,management.departmentId);
  const assignment=await assignmentStore.readAssignment(client,"task","department-task");
  assert.equal(assignment.recipients[0].id,member.id);
  await work.acceptAssignment(member,"task","department-task",assignment.roundId);
  assert.ok((await assignmentStore.readAssignment(client,"task","department-task")).recipients[0].acceptedAt);
  actor=outsider;
  const unrelated=await (await route.GET()).json();
  assert.equal(unrelated.boards.find(board=>board.id===management.id).tasks.length,0);
  await assert.rejects(work.acceptAssignment(outsider,"task","department-task",assignment.roundId),error=>error.status===403);
  // A snapshot already loaded in another tab remains stale until the client refetches.
  assert.equal(groups.groupBoards(cached.boards,"department",cached.departments).length,2);
  assert.equal(cached.boards.some(board=>board.id===management.id),false);
  // All board types use the same delivery rules, including several recipients.
  const latest=await db.loadWorkspaceFromDb();
  const extras=["construction","department","outsource"].map(kind=>({
    ...board(`multi-${kind}`,kind==="outsource"?"":"management"),kind,
    partnerName:kind==="outsource"?"TEST Thanh Tân partner":undefined,
    partnerType:kind==="outsource"?"company":undefined,
    tasks:[{...management.tasks[0],id:`multi-task-${kind}`,assignee:member.name,
      assignees:[member.name,outsider.name,admin.name]}]
  }));
  await db.saveWorkspaceToDb(latest.departments,[...latest.boards,...extras],{actor:admin,expectedRevision:latest.revision});
  for(const recipient of [member,outsider]){
    actor=recipient;
    const snapshot=await (await route.GET()).json();
    for(const extra of extras){
      assert.equal(snapshot.boards.find(b=>b.id===extra.id).tasks.length,1);
      const receipt=await assignmentStore.readAssignment(client,"task",extra.tasks[0].id);
      assert.equal(receipt.recipients.length,3);
      await work.acceptAssignment(recipient,"task",extra.tasks[0].id,receipt.roundId);
      assert.ok((await assignmentStore.readAssignment(client,"task",extra.tasks[0].id)).recipients.find(r=>r.id===recipient.id).acceptedAt);
    }
  }
  console.log("PASS: cross-department delivery, stale 2-vs-3-group reproduction, unrelated user denied, all three board types and three assignees with independent acceptance");
  await pg.close();
})().catch(error=>{console.error(error);process.exitCode=1;});

