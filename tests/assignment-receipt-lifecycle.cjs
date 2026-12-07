/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real component effects and event handlers with controlled network responses. */
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('src/components/AssignmentReceipt.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const tick=()=>new Promise(r=>setImmediate(r));
function harness(initial,kind='task',events=new Map()){
 const slots=[],pending=[],intervals=new Set(),calls=[];let cursor=0,tree,ctx={currentUser:{id:'me'},syncStatus:'saved'},props={kind,id:'task-1',version:'v1'},reply={status:200,body:initial},postReply=null,confirmed=false,deferred=null;
 const jsx=(type,props)=>({type,props});
 const memo=(fn,deps)=>{const i=cursor++,old=slots[i];if(!old||deps.some((v,j)=>v!==old.deps[j])){old?.cleanup?.();slots[i]={deps,cleanup:null};pending.push(()=>{slots[i].cleanup=fn();});}};
 const output={};const eventWindow={addEventListener(type,fn){if(!events.has(type))events.set(type,new Set());events.get(type).add(fn);},removeEventListener(type,fn){events.get(type)?.delete(fn);},dispatchEvent(event){for(const fn of events.get(event.type)??[])fn(event);}};
 vm.runInNewContext(code,{exports:output,AbortController,window:eventWindow,CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},document:{visibilityState:'visible'},require:id=>id==='react'?{
  useState(initial){const i=cursor++;if(!(i in slots))slots[i]=initial;return[slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];},useRef(initial){const i=cursor++;return slots[i]??(slots[i]={current:initial});},useEffect:memo
 }:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:{useWorkspace:()=>({...ctx,confirm:async options=>{calls.push({confirm:options});return confirmed;},refreshWorkspace:async()=>{calls.push({refresh:true});}})},
 setInterval(fn){intervals.add(fn);return fn;},clearInterval(fn){intervals.delete(fn);},fetch:async(url,options={})=>{
  calls.push({url,method:options.method??'GET',body:options.body?JSON.parse(options.body):undefined});
  if(options.method==='POST'){const result=postReply??{status:200,body:{assignment:{...reply.body.assignment,recipients:reply.body.assignment.recipients.map(p=>p.id==='me'?{...p,acceptedAt:'2026-12-07T03:00:00Z',unknown:false}:p)}}};return {ok:result.status===200,json:async()=>result.body};}
  if(deferred){const fn=deferred;deferred=null;return fn();}
  const current=reply;return {ok:current.status===200,json:async()=>current.body};
 }});
 function render(){cursor=0;tree=output.default(props);for(const effect of pending.splice(0))effect();return tree;}
 function flatten(n){return !n||typeof n!=='object'?[]:[n,...[n.props?.children].flat().flatMap(flatten)];}
 function text(n){return n==null||typeof n==='boolean'?'':typeof n!=='object'?String(n):[n.props?.children].flat().map(text).join('');}
 return {calls,events,render,byText:label=>flatten(tree).find(n=>n.type==='button'&&text(n)===label),textarea:()=>flatten(tree).find(n=>n.type==='textarea'),async settle(){await tick();render();},text:()=>text(tree),button:()=>flatten(tree).find(n=>n.type==='button'),alert:()=>flatten(tree).find(n=>n.props?.role==='alert'),response:r=>{reply=r;},post:r=>{postReply=r;},confirm:v=>{confirmed=v;},context:c=>{ctx={...ctx,...c};},props:p=>{props={...props,...p};},poll(){for(const fn of intervals)fn();},defer:fn=>{deferred=fn;},dispose(){for(const s of slots)s?.cleanup?.();}};
}
const fixture=(extra={})=>({assignment:{roundId:'round-a',recipients:[{id:'me',name:'Member',acceptedAt:null,unknown:false},{id:'other',name:'Other',acceptedAt:null,unknown:false}]},completed:false,...extra});
(async()=>{
 let h=harness(fixture());h.render();assert.match(h.text(),/Đang tải xác nhận/);await h.settle();assert.match(h.text(),/Đã nhận 0\/2/);assert.equal(h.button().props.children,'Nhận việc');
 h.confirm(false);h.button().props.onClick();await h.settle();assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
 h.confirm(true);h.button().props.onClick();await h.settle();assert.equal(h.calls.filter(c=>c.method==='POST').length,1);assert.match(h.text(),/Đã nhận 1\/2/);assert.match(h.text(),/Bạn đã nhận việc/);assert.equal(h.button(),undefined);assert.ok(h.calls.some(c=>c.refresh));h.dispose();
 h=harness(fixture());h.context({syncStatus:'saving'});h.render();await h.settle();assert.equal(h.calls.length,0,'Do not fetch task before workspace save');h.context({syncStatus:'saved'});h.render();await h.settle();assert.ok(h.button());
 h.post({status:409,body:{error:'Chặng đã thay đổi. Hãy tải lại.'}});h.confirm(true);h.button().props.onClick();await h.settle();assert.match(h.text(),/Chặng đã thay đổi/);assert.ok(h.alert());assert.equal(h.button().props.disabled,false,'Failure restores the action');assert.ok(!h.calls.some(c=>c.refresh));h.dispose();
 h=harness(fixture());h.response({status:500,body:{error:'Không thể tải xác nhận.'}});h.render();await h.settle();assert.ok(h.alert());assert.equal(h.button(),undefined,'Network error never invents an acceptance');h.response({status:200,body:fixture()});h.poll();await h.settle();assert.ok(h.button());assert.equal(h.alert(),undefined,'Polling recovers a transient failure');
 h.context({currentUser:{id:'unrelated'}});h.render();assert.equal(h.button(),undefined,'Creator/admin status cannot authorize accepting another person’s assignment');h.dispose();
 h=harness(fixture());let finish;h.defer(()=>new Promise(r=>{finish=r;}));h.render();h.props({version:'new-round'});h.render();await h.settle();finish({ok:true,json:async()=>fixture({completed:true})});await h.settle();assert.ok(h.button(),'Aborted prior GET cannot replace current data');h.dispose();
 h=harness(fixture(),'quick');h.render();await h.settle();h.confirm(true);h.button().props.onClick();await h.settle();assert.match(h.text(),/Bạn đã nhận việc/);assert.ok(!h.calls.some(c=>c.refresh),'Quick acceptance avoids a board reload');h.dispose();
 // A polling GET started before acceptance must not undo its success UI.
 h=harness(fixture(),'quick');h.render();await h.settle();let finishOldPoll;
 h.defer(()=>new Promise(resolve=>{finishOldPoll=resolve;}));h.poll();
 h.confirm(true);h.button().props.onClick();await h.settle();assert.match(h.text(),/Bạn đã nhận việc/);
 finishOldPoll({ok:true,json:async()=>fixture()});await h.settle();
 assert.match(h.text(),/Bạn đã nhận việc/,'Slow pre-acceptance poll cannot restore the old pending button');h.dispose();
 h=harness(fixture());h.render();await h.settle();let finishOlderGet;
 h.defer(()=>new Promise(resolve=>{finishOlderGet=resolve;}));h.poll();
 h.response({status:200,body:fixture({completed:true})});h.poll();await h.settle();
 finishOlderGet({ok:true,json:async()=>fixture()});await h.settle();
 assert.match(h.text(),/Việc đã hoàn tất/,'Responses arriving out of order preserve the newest state');assert.equal(h.button(),undefined);h.dispose();
 h=harness(fixture());h.render();await h.settle();h.byText('Từ chối').props.onClick();h.render();
 assert.ok(h.byText('Xác nhận từ chối').props.disabled,'Reason is required');
 h.textarea().props.onChange({target:{value:'Bận công việc khác'}});h.render();assert.equal(h.byText('Xác nhận từ chối').props.disabled,false);
 h.confirm(false);h.byText('Xác nhận từ chối').props.onClick();await h.settle();assert.equal(h.calls.filter(c=>c.method==='POST').length,0,'Cancel reject confirmation never writes');
 h.post({status:200,body:{assignment:{...fixture().assignment,recipients:fixture().assignment.recipients.map(p=>p.id==='me'?{...p,rejectedAt:'2026-12-07',rejectionReason:'Bận công việc khác'}:p)}}});
 h.confirm(true);h.byText('Xác nhận từ chối').props.onClick();await h.settle();assert.match(h.text(),/Bạn đã từ chối việc/);assert.match(h.text(),/Bận công việc khác/);assert.equal(h.byText('Nhận việc'),undefined);assert.equal(h.calls.find(c=>c.method==='POST').body.action,'reject');h.dispose();
 h=harness(fixture());h.render();await h.settle();const inline=harness(fixture(),'task',h.events);inline.render();await inline.settle();h.confirm(true);h.byText('Nhận việc').props.onClick();await h.settle();await inline.settle();assert.match(inline.text(),/Bạn đã nhận việc/,'Top and inline actions update together without waiting for polling');h.dispose();inline.dispose();
 h=harness(fixture({completed:true}));h.render();await h.settle();assert.match(h.text(),/Việc đã hoàn tất/);assert.equal(h.button(),undefined);h.dispose();
 console.log('PASS: real effect loading/save wait, confirmation cancel/accept, independent 1/2 receipt, POST conflict recovery, GET failure/retry, unrelated user, aborted response, quick acceptance, late-poll race, out-of-order GETs completed task, reject reason/cancel/save and synchronized controls');
})().catch(e=>{console.error(e);process.exitCode=1;});
