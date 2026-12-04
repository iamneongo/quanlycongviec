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
  const query = async (sql, args) => {
    const r = args ? await pg.query(sql, args) : (await pg.exec(sql)).at(-1);
    return {
      ...r,
      rowCount: /^\s*SELECT/i.test(sql)
        ? r.rows.length
        : (r.affectedRows ?? r.rows?.length ?? 0),
    };
  };
  const client = { query, release() {} };
  globalThis.__pgPool = { connect: async () => client, query };
  process.env.DATABASE_URL = "postgres://isolated/test";
  const db = load("lib/db"),
    trash = load("lib/trash"),
    quick = load("lib/quickTasks"),
    messages = load("lib/quickMessages");
  const creator = {
      id: "creator",
      name: "Creator",
      role: "admin",
      active: true,
    },
    other = { id: "other", name: "Other", role: "member", active: true };
  await db.createTables(client);
  for (const user of [creator, other])
    await query(
      "INSERT INTO users(id,name,password_hash,role,employee_code) VALUES($1,$2,'test',$3,$1)",
      [user.id, user.name, user.role],
    );
  const task = {
    id: "task-test",
    title: "Thanh Tân trash test",
    columnId: "todo",
    description: "Rich text",
    priority: "medium",
    tags: [],
    assignee: "Other",
    assignees: ["Other"],
    subtasks: [{ id: "s", title: "Checklist", completed: true }],
    documents: [
      {
        id: "doc",
        name: "file.txt",
        url: "/uploads/file.txt",
        type: "doc",
        uploadedBy: "Other",
      },
    ],
    handoffs: [
      {
        id: "h",
        stepCode: "B1",
        assignee: "Other",
        documents: [],
        startedAt: "2026-12-04T01:00:00Z",
      },
    ],
    history: [],
    createdById: creator.id,
    createdBy: creator.name,
    createdAt: "2026-12-04T01:00:00Z",
  };
  const board = {
    id: "thanh-tan-test",
    departmentId: "",
    icon: "",
    title: "Thanh Tân isolated",
    description: "",
    columns: [{ id: "todo", title: "Chờ xử lý", color: "gray" }],
    timelineSteps: [],
    tasks: [task],
  };
  await db.saveWorkspaceToDb([], [board]);
  let ws = await db.loadWorkspaceFromDb();
  ws.boards[0].tasks = [];
  await assert.rejects(
    db.saveWorkspaceToDb([], ws.boards, {
      actor: other,
      expectedRevision: ws.revision,
    }),
    /Chỉ người tạo/,
  );
  await db.saveWorkspaceToDb([], ws.boards, {
    actor: creator,
    expectedRevision: ws.revision,
  });
  let entries = await trash.listTrash(creator);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "task");
  assert.equal(
    Date.parse(entries[0].expires_at) - Date.parse(entries[0].deleted_at),
    30 * 86400000,
  );
  assert.equal((await trash.listTrash(other)).length, 0);
  await assert.rejects(
    trash.restoreTrash(other, entries[0].id),
    (error) => error.status === 404,
  );
  await trash.restoreTrash(creator, entries[0].id);
  ws = await db.loadWorkspaceFromDb();
  assert.deepEqual(
    JSON.parse(JSON.stringify(ws.boards[0].tasks[0].documents)),
    task.documents,
  );
  assert.equal(ws.boards[0].tasks[0].createdById, creator.id);
  assert.equal(ws.boards[0].tasks[0].handoffs.length, 1);
  assert.equal(ws.boards[0].tasks[0].subtasks[0].completed, true);
  assert.equal((await trash.listTrash(creator)).length, 0);
  await db.saveWorkspaceToDb([], [], {
    actor: creator,
    expectedRevision: ws.revision,
  });
  entries = await trash.listTrash(creator);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].kind, "board");
  assert.equal((await db.loadWorkspaceFromDb()).boards.length, 0);
  await trash.restoreTrash(creator, entries[0].id);
  ws = await db.loadWorkspaceFromDb();
  assert.equal(ws.boards[0].tasks.length, 1);
  assert.equal(ws.boards[0].tasks[0].id, task.id);
  // Separate child snapshot survives deleting its parent; require restoring parent first.
  ws.boards[0].tasks = [];
  await db.saveWorkspaceToDb([], ws.boards, {
    actor: creator,
    expectedRevision: ws.revision,
  });
  ws = await db.loadWorkspaceFromDb();
  await db.saveWorkspaceToDb([], [], {
    actor: creator,
    expectedRevision: ws.revision,
  });
  entries = await trash.listTrash(creator);
  const child = entries.find((item) => item.kind === "task"),
    parent = entries.find((item) => item.kind === "board");
  await assert.rejects(
    trash.restoreTrash(creator, child.id),
    (error) => error.status === 409,
  );
  await trash.restoreTrash(creator, parent.id);
  await trash.restoreTrash(creator, child.id);
  // Expired snapshots cannot be restored even before the hourly cleanup runs.
  ws = await db.loadWorkspaceFromDb();
  ws.boards[0].tasks = [];
  await db.saveWorkspaceToDb([], ws.boards, {
    actor: creator,
    expectedRevision: ws.revision,
  });
  entries = await trash.listTrash(creator);
  await query(
    "UPDATE trash_items SET expires_at=NOW()-INTERVAL '1 second' WHERE id=$1",
    [entries[0].id],
  );
  await assert.rejects(
    trash.restoreTrash(creator, entries[0].id),
    (error) => error.status === 404,
  );
  assert.equal((await trash.listTrash(creator)).length, 0);
  const q = await quick.createQuickTask(creator, {
    id: "quick-test",
    title: "Quick trash test",
    assigneeIds: [other.id],
  });
  await messages.sendQuickMessage(creator, q.id, {
    id: "message-test",
    body: "Keep this discussion",
    attachments: [
      { name: "file.txt", url: "/uploads/file.txt", size: 12, type: "doc" },
    ],
  });
  await assert.rejects(
    quick.trashQuickTask(other, q.id),
    (error) => error.status === 403,
  );
  await quick.trashQuickTask(creator, q.id);
  assert.equal(
    (await quick.listQuickTasks(other, new URLSearchParams())).total,
    0,
  );
  await assert.rejects(
    messages.getQuickConversation(other, q.id, {}),
    (error) => error.status === 404,
  );
  entries = await trash.listTrash(creator);
  await trash.restoreTrash(creator, entries[0].id);
  const restored = await messages.getQuickConversation(other, q.id, {});
  assert.equal(restored.messages.length, 1);
  assert.equal(restored.messages[0].attachments.length, 1);
  assert.equal(
    (await quick.listQuickTasks(other, new URLSearchParams())).total,
    1,
  );
  await quick.trashQuickTask(creator, q.id);
  await query(
    "UPDATE trash_items SET expires_at=NOW()-INTERVAL '1 second' WHERE kind='quick'",
  );
  await trash.purgeExpiredTrash();
  assert.equal(
    (await query("SELECT * FROM quick_task_messages")).rows.length,
    0,
  );
  assert.equal((await query("SELECT * FROM quick_tasks")).rows.length, 0);
  await pg.close();
  delete globalThis.__pgPool;
  console.log(
    "PASS trash: task and board snapshots, exact 30 days, owner permissions, parent restore order, expiry, quick-task visibility, message/file preservation and expired conversation cleanup",
  );
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
