/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the actual receipt component with deterministic hooks. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
let cursor=0,fixture=null,account='receiver',confirmation=false,calls=[],states=[];
const jsx=(type,props)=>({type,props});
const exportsObject={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/AssignmentReceipt.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,{
 window:{dispatchEvent(){}},CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},exports:exportsObject,require:id=>id==='react'?{useEffect(){},useRef:()=>({current:0}),useState(initial){const i=cursor++;const value=i===0?fixture:initial;return[value,next=>{states[i]=next;}];}}:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:{useWorkspace:()=>({currentUser:{id:account},syncStatus:'saved',confirm:async()=>confirmation,refreshWorkspace:async()=>{calls.push('refresh');}})},
 fetch:async(url,options)=>{calls.push({url,body:JSON.parse(options.body)});return {ok:true,json:async()=>({assignment:{...fixture.assignment,recipients:fixture.assignment.recipients.map(p=>({...p,acceptedAt:'2026-12-07T02:30:00Z'}))}})};}
});
function render(data){fixture=data;cursor=0;states=[];return exportsObject.default({kind:'task',id:'test-task'});}
function flatten(node){return !node||typeof node!=='object'?[]:[node,...[node.props?.children].flat().flatMap(flatten)];}
function text(node){return node===null||node===undefined||typeof node==='boolean'?'':typeof node!=='object'?String(node):[node.props?.children].flat().map(text).join('');}
const data=(recipient={},completed=false)=>({assignment:{roundId:'round-1',recipients:[{id:'receiver',name:'Member',acceptedAt:null,unknown:false,...recipient}]},completed});
(async()=>{
 let tree=render(data());let button=flatten(tree).find(n=>n.type==='button');assert.equal(text(button),'Nhận việc');assert.match(text(tree),/Bạn được giao việc này/);
 button.props.onClick();await new Promise(r=>setImmediate(r));assert.equal(calls.length,0,'Cancel confirmation never submits');
 confirmation=true;button.props.onClick();await new Promise(r=>setImmediate(r));assert.equal(calls[0].body.roundId,'round-1');assert.equal(calls[1],'refresh');assert.ok(states[0].assignment.recipients[0].acceptedAt);
 tree=render(data({unknown:true}));assert.equal(text(flatten(tree).find(n=>n.type==='button')),'Nhận việc','Legacy receipt keeps the same recognizable action');
 tree=render(data({acceptedAt:'2026-12-07'}));assert.match(text(tree),/Bạn đã nhận việc/);assert.equal(flatten(tree).filter(n=>n.type==='button').length,0,'Already accepted task does not invite another acceptance');
 tree=render(data({},true));assert.match(text(tree),/Việc đã hoàn tất/);assert.equal(flatten(tree).filter(n=>n.type==='button').length,0);
 account='unrelated';tree=render(data());assert.equal(flatten(tree).filter(n=>n.type==='button').length,0,'Only the recipient sees the acceptance action');
 tree=render(null);assert.match(text(tree),/Đang tải xác nhận/);
 const source=fs.readFileSync('src/components/TaskModal.tsx','utf8');const receipt=source.indexOf('<AssignmentReceipt');assert.ok(receipt<source.indexOf('{/* Drawer Tabs */}')&&receipt<source.indexOf('{activeTab === "details"'),'Receipt remains above both tabs');assert.equal((source.match(/<AssignmentReceipt/g)||[]).length,2,'Top and current-step controls share server state');
 console.log('PASS: pending, legacy, accepted, completed, unrelated, loading, confirmation cancel/save, single receipt above both task tabs');
})().catch(error=>{console.error(error);process.exitCode=1;});
