/* eslint-disable @typescript-eslint/no-require-imports -- Isolated hook harness needs CommonJS loading for the actual TypeScript module. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
let params = new URLSearchParams();
let pathname = '/';
let state = [], cursor = 0, dirty = false;
const router = {replace(next) { params = new URL(next, 'http://test').searchParams; }};
const exportsObject = {};
const code = ts.transpileModule(fs.readFileSync('src/lib/useLinkedTaskSelection.ts', 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
vm.runInNewContext(code, {exports:exportsObject,URLSearchParams,require: id => id === 'react' ? {
  useCallback: fn => fn,
  useState(initial) { const index=cursor++; if (!(index in state)) state[index]=initial; return [state[index], value => {state[index]=value;dirty=true;}]; }
} : {useSearchParams:()=>params,usePathname:()=>pathname,useRouter:()=>router}});
function render(pair=false) { let result; do {dirty=false;cursor=0;result=pair ? [exportsObject.useLinkedTaskSelection(false),exportsObject.useLinkedTaskSelection()] : exportsObject.useLinkedTaskSelection();} while(dirty); return result; }
assert.equal(render()[0],null);
params = new URLSearchParams('board=thanh-tan&task=one');
assert.equal(render()[0],'one','Preserved page responds to client navigation');
render()[1](null);
assert.equal(params.has('task'),false,'Closing removes stale task query');
assert.equal(render()[0],null);
params = new URLSearchParams('board=thanh-tan&task=one');
assert.equal(render()[0],'one','Same task can reopen from report after closing');
params = new URLSearchParams('board=thanh-tan&task=two');
assert.equal(render()[0],'two','Next linked task replaces previous selection');
render()[1]('local-card');
assert.equal(render()[0],'local-card','Opening a card still works');
state=[];params=new URLSearchParams('task=quick-one');pathname='/quick-tasks';
let pair=render(true);
assert.equal(pair[0][0],'quick-one');assert.equal(pair[1][0],'quick-one');
pair[0][1](null);pair=render(true);
assert.equal(pair[0][0],null);assert.equal(pair[1][0],'quick-one','List filter changes do not close conversation');
pair[1][1](null);pair=render(true);
assert.equal(pair[1][0],null);
params=new URLSearchParams('task=quick-one');pair=render(true);
assert.equal(pair[0][0],'quick-one');assert.equal(pair[1][0],'quick-one','Quick task reopens after returning from report');
console.log('PASS: retained-page links, close/reopen same task, board selection and quick conversation selection');
