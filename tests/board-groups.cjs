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
  });
  return exports;
}
(async () => {
  const { PGlite } = require(
    path.join(
      process.env.TEMP,
      "quanlycongviec-board-db-test/node_modules/@electric-sql/pglite",
    ),
  );
  const pg = new PGlite();
  const client = {
    query: async (sql, args) => {
      const r = args ? await pg.query(sql, args) : (await pg.exec(sql)).at(-1);
      return {
        ...r,
        rowCount: /^\s*SELECT/i.test(sql)
          ? r.rows.length
          : (r.affectedRows ?? r.rows?.length ?? 0),
      };
    },
    release() {},
  };
  globalThis.__pgPool = { connect: async () => client };
  process.env.DATABASE_URL = "postgres://isolated/test";
  const db = load("lib/db");
  const { groupBoards } = load("lib/boardGroups");
  const admin = { id: "admin", name: "Admin", role: "admin" };
  const member = { id: "member", name: "Member", role: "member" };
  await db.createTables(client);
  await client.query(
    "INSERT INTO departments(id,name,icon,color) VALUES('finance','Tài chính','', 'blue'),('design','Thiết kế','','blue')",
  );
  const base = {
    departmentId: "finance",
    icon: "",
    title: "Board",
    description: "",
    columns: [],
    timelineSteps: [],
    tasks: [],
  };
  const boards = [
    { ...base, id: "d1", kind: "department" },
    { ...base, id: "d2", kind: "department" },
    { ...base, id: "d3", kind: "department", departmentId: "design" },
    {
      ...base,
      id: "o1",
      kind: "outsource",
      departmentId: "",
      partnerName: "Kiến Hưng",
      partnerType: "company",
    },
    {
      ...base,
      id: "o2",
      kind: "outsource",
      departmentId: "",
      partnerName: "KIẾN HƯNG",
      partnerType: "company",
    },
    {
      ...base,
      id: "o3",
      kind: "outsource",
      departmentId: "",
      partnerName: "Kiến Hưng",
      partnerType: "individual",
    },
    { ...base, id: "o4", kind: "outsource" },
  ];
  await db.saveWorkspaceToDb([], boards, { actor: admin });
  let ws = await db.loadWorkspaceFromDb();
  assert.equal(ws.boards.length, 7);
  assert.equal(ws.boards.find((b) => b.id === "o1").partnerName, "Kiến Hưng");
  assert.equal(ws.boards.find((b) => b.id === "o3").partnerType, "individual");
  assert.equal(groupBoards(ws.boards, "department", ws.departments).length, 2);
  assert.equal(
    groupBoards(ws.boards, "department", ws.departments)[0].boards.length,
    2,
  );
  assert.equal(groupBoards(ws.boards, "outsource", ws.departments).length, 3);
  assert.equal(
    groupBoards(ws.boards, "outsource", ws.departments)[0].boards.length,
    2,
  );
  assert.ok(
    groupBoards(ws.boards, "outsource", ws.departments).some(
      (g) => g.title === "Chưa chọn đối tác",
    ),
  );
  ws.boards.find((b) => b.id === "o1").partnerName = "Forged";
  await assert.rejects(
    db.saveWorkspaceToDb(ws.departments, ws.boards, {
      actor: member,
      expectedRevision: ws.revision,
    }),
    /Thành viên/,
  );
  ws = await db.loadWorkspaceFromDb();
  ws.boards.find((b) => b.id === "d1").kind = "outsource";
  ws.boards.find((b) => b.id === "d1").partnerName = "Đối tác mới";
  ws.boards.find((b) => b.id === "d1").partnerType = "individual";
  await db.saveWorkspaceToDb(ws.departments, ws.boards, {
    actor: admin,
    expectedRevision: ws.revision,
  });
  ws = await db.loadWorkspaceFromDb();
  assert.equal(ws.boards.find((b) => b.id === "d1").partnerType, "individual");
  assert.equal(ws.boards.find((b) => b.id === "o1").partnerName, "Kiến Hưng");
  await pg.close();
  delete globalThis.__pgPool;
  console.log(
    "PASS: department nesting, company/person groups, case-insensitive partner grouping, legacy unassigned boards, DB round-trip, member rejection and admin reclassification",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
