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
 process.env.DATABASE_URL='postgres://isolated/schema';globalThis.__pgPool={};delete globalThis.__workspaceSchema;
 const db=load('lib/db');let release;let ddl=0;const client={query:async()=>{ddl++;if(ddl===1)await new Promise(r=>{release=r;});return {rows:[],rowCount:0};}};
 const init1=db.createTables(client),init2=db.createTables({query:async()=>{throw new Error('Second request must wait for the existing setup');}});assert.equal(ddl,1);release();await Promise.all([init1,init2]);assert.equal(ddl,2,'Trash + workspace DDL run once');await db.createTables(client);assert.equal(ddl,2,'Normal requests skip ALTER TABLE');
 globalThis.__pgPool={};await db.createTables(client);assert.equal(ddl,4,'New pool initializes separately');
 globalThis.__pgPool={};let fail=true;const flaky={query:async()=>{if(fail){fail=false;throw new Error('Setup failure');}return {rows:[]};}};
 await assert.rejects(db.createTables(flaky));assert.equal(globalThis.__workspaceSchema,undefined);await db.createTables(flaky);assert.ok(globalThis.__workspaceSchema,'Failed initialization may retry');
 console.log('PASS: concurrent route requests share schema initialization, warm requests skip DDL, new pools and failed setup retry safely');
})().catch(e=>{console.error(e);process.exitCode=1;});
