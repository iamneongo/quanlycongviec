/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the actual provider with a deterministic React/browser harness. */
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const slots=[],effects=[],intervals=new Map(), listeners=new Map(); let cursor=0, tree, requests=[], deferredGet=null, putStatus=200;
const member={id:'member',name:'Receiver',role:'member'};
let server={revision:1,departments:[],users:[member],boards:[{id:'old',title:'Old',tasks:[]}]};
const clone=x=>JSON.parse(JSON.stringify(x));
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>clone(data)});
const router={push(url){window.location.search=new URL(url,'https://test').search;this.last=url;},replace(url){this.last=url;}};
const window={location:{search:''},addEventListener(n,fn){listeners.set(n,fn);},removeEventListener(){},dispatchEvent(e){this.lastEvent=e;}};
const document={visibilityState:'visible',addEventListener(n,fn){listeners.set(n,fn);},removeEventListener(){}};
const memo=(fn,deps)=>{const i=cursor++, old=slots[i];if(!old||!deps||deps.some((d,j)=>d!==old.deps[j]))slots[i]={value:fn(),deps};return slots[i].value;};
const react={createContext:()=>({Provider:'provider'}),useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return[slots[i],v=>{slots[i]=typeof v==='function'?v(slots[i]):v;}];},useRef(v){const i=cursor++;return slots[i]??(slots[i]={current:v});},useCallback:(f,d)=>memo(()=>f,d),useMemo:memo,useEffect(fn,deps){memo(()=>{effects.push(fn);},deps);}};
const jsx=(type,props)=>({type,props});
const exportsObject={};
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
const guard={};vm.runInNewContext(compile('src/lib/workspaceSync.ts'),{exports:guard});
vm.runInNewContext(compile('src/components/WorkspaceProvider.tsx'),{
 exports:exportsObject,require:id=>id==='react'?react:id==='react/jsx-runtime'?{jsx,jsxs:jsx}:id==='next/navigation'?{useRouter:()=>router,usePathname:()=>'/'}:id==='@/lib/workspaceSync'?guard:id.includes('Sidebar')?{Sidebar:'sidebar'}:{},
 window,document,URLSearchParams,CustomEvent:class{constructor(type,options){this.type=type;this.detail=options.detail;}},
 setTimeout,clearTimeout,setInterval(fn,ms){const id=intervals.size+1;intervals.set(id,{fn,ms});return id;},clearInterval(id){intervals.delete(id);},
 fetch:async(url,options={})=>{requests.push({url,...options});if(url==='/api/auth/me')return response({user:member});if(url==='/api/notifications')return response({notifications:[]});if(options.method==='PUT'){if(putStatus!==200)return response({error:'test failure'},putStatus);server={...server,...JSON.parse(options.body),revision:server.revision+1};return response({revision:server.revision});}if(deferredGet){const fn=deferredGet;deferredGet=null;return fn();}return response(server);}
});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function render(){cursor=0;tree=exportsObject.WorkspaceShell({children:null});for(const effect of effects.splice(0))effect();return tree.props.value;}
const flush=async()=>{await sleep(5);return render();};
function find(node,type){if(!node||typeof node!=='object')return null;if(node.type===type)return node;for(const child of [node.props?.children].flat()) {const result=find(child,type);if(result)return result;}return null;}
(async()=>{
 render();let ctx=await flush();assert.equal(ctx.boards.length,1);
 server.boards.push({id:'new-department',title:'Ban Giám Đốc',tasks:[{id:'assigned'}]});server.revision++;
 listeners.get('focus')();ctx=await flush();assert.equal(ctx.boards.length,2,'Open recipient tab gets new department board on focus');
 assert.equal(ctx.syncStatus,'saved','Background refresh does not enter loading state');
 server.boards[1].tasks.push({id:'second'});server.revision++;
 for(const interval of intervals.values())if(interval.ms===15000)interval.fn();ctx=await flush();assert.equal(ctx.boards[1].tasks.length,2,'Periodic refresh delivers tasks without notifications');
 document.visibilityState='hidden';let before=requests.length;listeners.get('visibilitychange')();await flush();assert.equal(requests.length,before,'Hidden tab avoids refresh');
 document.visibilityState='visible';listeners.get('visibilitychange')();await flush();
 let resolveGet;deferredGet=()=>new Promise(resolve=>{resolveGet=resolve;});listeners.get('focus')();await sleep(1);
 ctx.setBoards(prev=>prev.map(b=>({...b,title:'Local edit'})));resolveGet(response({...server,revision:99,boards:[]}));ctx=await flush();assert.equal(ctx.boards[0].title,'Local edit','Response arriving after edit cannot overwrite it');
 before=requests.length;listeners.get('focus')();await flush();assert.equal(requests.length,before,'Pending save prevents polling');
 const notification=ctx.notifyUsers([{recipientName:'Receiver',type:'assigned',title:'Assigned',message:'Test'}]);
 await notification;ctx=await flush();const putIndex=requests.findIndex(r=>r.method==='PUT'),postIndex=requests.findIndex(r=>r.url==='/api/notifications'&&r.method==='POST');assert.ok(postIndex>putIndex,'Notification follows confirmed save');
 assert.equal(JSON.parse(requests[putIndex].body).revision,3,'Discarded response cannot advance the save revision');
 putStatus=500;ctx.setBoards(prev=>prev.map(b=>({...b,title:'Unsaved'})));await sleep(180);ctx=await flush();assert.equal(ctx.syncStatus,'error');
 before=requests.length;listeners.get('online')();await ctx.refreshWorkspace();await ctx.notifyUsers([{recipientName:'Receiver'}]);ctx=await flush();assert.equal(requests.length,before,'Failed save blocks refresh and phantom notifications');assert.equal(ctx.boards[0].title,'Unsaved');
 // Recover through the same explicit confirmed reload used by the error UI.
 putStatus=200;ctx.setBoards(prev=>prev);await sleep(180);ctx=await flush();
 server.boards.push({id:'from-notification',tasks:[{id:'fresh-task'}]});server.revision++;
 find(tree,'sidebar').props.onOpenNotification({id:'n',boardId:'from-notification',taskId:'fresh-task'});ctx=await flush();assert.equal(ctx.activeBoardId,'from-notification');assert.equal(ctx.boards.length,3);assert.equal(router.last,'/?board=from-notification&task=fresh-task','Notification opens uncached board/task directly');
 putStatus=409;ctx.setBoards(prev=>prev);await sleep(180);ctx=await flush();before=requests.length;listeners.get('focus')();await ctx.refreshWorkspace();await flush();assert.equal(requests.length,before,'Conflict cannot be overwritten by automatic refresh');
 const g=new guard.WorkspaceSyncGuard();g.reset();const first=g.edit();const second=g.edit();g.saved(first);assert.ok(g.dirty,'Older completed save cannot mark newer pending save clean');g.saved(second);assert.ok(!g.dirty);
 console.log('PASS: provider focus, interval, visibility, online, new board/task delivery, dirty/failure/conflict protection, in-flight edit race, save-before-notify, direct notification navigation, queued saves');
})().catch(error=>{console.error(error);process.exitCode=1;});
