/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the actual UI with isolated account contexts. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm"),ts=require("typescript"),React=require("react");
const {renderToStaticMarkup}=require("react-dom/server");
let user={id:"a",name:"Thành viên A",role:"member"};const modules={};
function load(name){
  if(modules[name])return modules[name];
  const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,"../src",name+".tsx"),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const exports={};modules[name]=exports;
  vm.runInNewContext(code,{exports,require:id=>id==="@/components/WorkspaceProvider"?{useWorkspace:()=>({currentUser:user,sidebarCollapsed:true,setSidebarCollapsed(){}})}:id==="next/link"?{default:({children,href,...props})=>React.createElement("a",{...props,href},children)}:id.startsWith("@/")?load(id.slice(2)):require(id),console,Date,AbortController});
  return exports;
}
const reply=load("components/AssistantReply");
let html=renderToStaticMarkup(React.createElement(reply.AnswerText,{content:"### Cần chú ý\nBạn còn **2 việc chưa nhận**.\n- Việc A\n- Việc B\n\n1. Mở task\n2. Nhận việc\n<img src=x onerror=alert(1)>\n[Link giả](javascript:alert(1))"}));
assert.match(html,/<h3/);assert.match(html,/<strong[^>]*>2 việc chưa nhận/);assert.match(html,/<ul/);assert.match(html,/<ol/);assert.doesNotMatch(html,/<img|href="javascript|<script/);
const message={id:"1",role:"assistant",content:"Tóm tắt\n"+"Nội dung dài. ".repeat(200),source:"workspace",references:[{kind:"task",id:"t",title:"Việc Thanh Tân",boardTitle:"Thanh Tân",url:"/?board=b&task=t"}]};
html=renderToStaticMarkup(React.createElement(reply.default,{message}));assert.match(html,/<details/);assert.match(html,/Xem toàn bộ câu trả lời/);assert.match(html,/task=t/);assert.match(html,/Tổng hợp trực tiếp/);
html=renderToStaticMarkup(React.createElement(reply.default,{message:{...message,content:"Mở **[TEST] Việc A (C++)** để xử lý.",references:[{...message.references[0],title:"[TEST] Việc A (C++)"}]}}));
assert.equal((html.match(/task=t/g)||[]).length,1);assert.match(html,/Mở công việc/);assert.doesNotMatch(html,/border-y/);
const Page=load("app/(workspace)/assistant/page").default;
const a=renderToStaticMarkup(React.createElement(Page));assert.match(a,/riêng của Thành viên A/);assert.doesNotMatch(a,/Theo dõi thành viên|Thống kê và công việc/);assert.match(a,/role="log"/);
user={id:"b",name:"Thành viên B",role:"member"};
const b=renderToStaticMarkup(React.createElement(Page));assert.match(b,/riêng của Thành viên B/);assert.doesNotMatch(b,/Thành viên A/);
user=null;assert.equal(renderToStaticMarkup(React.createElement(Page)),"");
console.log("PASS: semantic answers, safe HTML/link handling, expandable long replies, inline verified task links, single-column chat and account-specific shell");
