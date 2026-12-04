/* eslint-disable @typescript-eslint/no-require-imports -- Runs the actual TS permission and DB modules against isolated PostgreSQL. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = {};
function load(name,overrides={}) {
  if (cache[name]) return cache[name];
  const exports = {};
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  vm.runInNewContext(code,{exports,require:id=>id in overrides?overrides[id]:id.startsWith('@/')?load(id.slice(2),overrides):require(id),process,globalThis,console,Date,URL,Buffer});
  return cache[name]=exports;
}
(async()=>{
 const {forbiddenProtectedTaskField:forbidden}=load('lib/taskPermissions');
 const creator={id:'creator',name:'Creator',role:'member'};
 const recipient={id:'recipient',name:'Recipient',role:'member'};
 const otherAdmin={id:'admin',name:'Other admin',role:'admin'};
 const task={id:'test-task',title:'Original',description:'Original description',columnId:'todo',priority:'medium',tags:[],subtasks:[],assignee:recipient.name,assignees:[recipient.name],sponsor:creator.name,createdById:creator.id,createdBy:creator.name,createdAt:'2026-12-04T02:00:00.000Z'};
 for(const actor of [recipient,otherAdmin]) for(const [key,value] of Object.entries({title:'Changed',description:'Changed',tags:[{id:'tag',label:'New',color:'blue'}],folderName:'Changed',departmentId:'other',stepId:'other',createdAt:'2027-01-01',priority:'urgent',dueDate:'2026-12-30',sponsor:actor.name,columnId:'doing',assignee:creator.name})){
   const next={...task,[key]:value};if(key==='assignee')next.assignees=[creator.name];
   assert.ok(forbidden(task,next,actor,'done'),`${actor.role} cannot edit ${key}`);
   assert.equal(forbidden(task,next,creator,'done'),null,`Creator can edit ${key}`);
 }
 assert.equal(forbidden(task,{...task,subtasks:[{id:'s',title:'Work',completed:true}],documents:[{id:'doc'}]},recipient,'done'),null,'Checklist and shared files remain usable');
 const forwarded={...task,assignee:creator.name,assignees:[creator.name],handoffs:[{assignee:creator.name,assignees:[creator.name]}],history:[{action:'handoff'}]};
 assert.equal(forbidden(task,forwarded,recipient,'done'),null,'Workflow handoff remains allowed');
 assert.equal(forbidden(task,{...task,columnId:'done',completedAt:'2026-12-04T04:00:00Z',history:[{action:'completed'}]},recipient,'done'),null,'Workflow completion remains allowed');
 assert.ok(forbidden(task,{...task,createdById:recipient.id,title:'Forged'},recipient,'done'),'Forging creator does not grant edit access');
 console.log('PASS: creator-only information fields, unrelated admin, shared work and workflow exceptions');
 const pglitePath=process.env.PGLITE_TEST_MODULE || path.join(process.env.TEMP,'quanlycongviec-board-db-test/node_modules/@electric-sql/pglite');
 if (!fs.existsSync(pglitePath)) {console.log('SKIP: isolated DB integration (set PGLITE_TEST_MODULE to a PGlite installation)');return;}
 const {PGlite}=require(pglitePath);const pg=new PGlite();
 const client={query:async(sql,args)=>{const r=args?await pg.query(sql,args):(await pg.exec(sql)).at(-1);return {...r,rowCount:r.affectedRows??r.rows?.length??0};},release(){}};
 globalThis.__pgPool={connect:async()=>client};process.env.DATABASE_URL='postgres://isolated/test';
 const db=load('lib/db',{'@/lib/auth':{},'@/data/initialData':{INITIAL_BOARDS:[],INITIAL_DEPARTMENTS:[]}});
 await db.createTables(client);
 const board={id:'thanh-tan',departmentId:'',icon:'',title:'Thanh Tân test',description:'',kind:'construction',lifecycleStatus:'in_progress',projectStatus:'design',columns:[{id:'todo',title:'Chờ xử lý',color:'gray'},{id:'done',title:'Hoàn thành',color:'green'}],timelineSteps:[],tasks:[task]};
 await db.saveWorkspaceToDb([], [board]);
 for(const actor of [recipient,otherAdmin]){
   let ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks=[];
   await assert.rejects(()=>db.saveWorkspaceToDb(ws.departments,ws.boards,{actor,expectedRevision:ws.revision}),/Chỉ người tạo.*xóa/,'Noncreator delete must fail');
   ws=await db.loadWorkspaceFromDb();ws.boards=[];
   await assert.rejects(()=>db.saveWorkspaceToDb(ws.departments,ws.boards,{actor,expectedRevision:ws.revision}),/Chỉ người tạo.*xóa/,'Deleting containing board cannot bypass task ownership');
   for(const field of ['title','description','folderName']){ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks[0][field]='Changed';await assert.rejects(()=>db.saveWorkspaceToDb(ws.departments,ws.boards,{actor,expectedRevision:ws.revision}),/Chỉ người tạo/);}
 }
 let ws=await db.loadWorkspaceFromDb();ws.boards[0].tasks[0].title='Creator edited';await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:creator,expectedRevision:ws.revision});
 ws=await db.loadWorkspaceFromDb();assert.equal(ws.boards[0].tasks[0].title,'Creator edited');
 // A member who cannot see this task submits the same metadata and no tasks.
 ws.boards[0].tasks=[];await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:{id:'other',name:'Other',role:'member'},expectedRevision:ws.revision});
 ws=await db.loadWorkspaceFromDb();assert.equal(ws.boards[0].tasks.length,1,'Hidden task must be preserved');
 ws.boards[0].tasks=[];await db.saveWorkspaceToDb(ws.departments,ws.boards,{actor:creator,expectedRevision:ws.revision});
 assert.equal((await db.loadWorkspaceFromDb()).boards[0].tasks.length,0,'Creator deletion works');
 await pg.close();delete globalThis.__pgPool;
 console.log('PASS: actual DB save rejects noncreator deletion/board deletion/metadata edits, preserves hidden tasks, permits creator edit/delete');
})().catch(error=>{console.error(error);process.exitCode=1;});
