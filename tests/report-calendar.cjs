/* eslint-disable @typescript-eslint/no-require-imports -- Standalone CommonJS harness executes the actual TS modules without adding a test runner. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");
const modules = {};
function load(name) {
  if (modules[name]) return modules[name];
  const exports = {};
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
    require: (id) => (id.startsWith("@/") ? load(id.slice(2)) : require(id)),
    Intl,
    Date,
    Set,
    Map,
  });
  return (modules[name] = exports);
}
const { calendarWork, workload, dateKey } = load("lib/reportCalendar");
const { getWeekDates } = load("lib/taskMetrics");
const admin = { id: "admin", name: "Admin", role: "admin" };
const member = { id: "a", name: "An", role: "member" };
const days = getWeekDates("2026-12-04", 0);
const task = (id, more) => ({
  id,
  title: id,
  columnId: "todo",
  assignee: "An",
  createdAt: "2026-11-30T08:00:00Z",
  ...more,
});
const board = {
  id: "thanh-tan",
  title: "Thanh Tân",
  columns: [
    { id: "todo", title: "Chờ xử lý" },
    { id: "doing", title: "Đang làm" },
    { id: "done", title: "Hoàn thành" },
  ],
  tasks: [
    task("old-overdue", { dueDate: "2026-11-20" }),
    task("due-today", { dueDate: "2026-12-04" }),
    task("unplanned", { columnId: "doing", assignees: ["An", "Bình"] }),
    task("legacy-done", {
      columnId: "done",
      dueDate: "2026-11-30",
      history: [{ action: "completed", createdAt: "2026-12-01T01:00:00Z" }],
    }),
    task("pending-handoff", {
      columnId: "doing",
      handoffs: [{ assignee: "An", startedAt: "2026-12-02T08:00:00Z" }],
    }),
    task("accepted-handoff", {
      handoffs: [
        {
          assignee: "An",
          startedAt: "2026-12-02T08:00:00Z",
          acceptedAt: "2026-12-03T08:00:00Z",
        },
      ],
    }),
    task("private", { assignee: "Bình" }),
    task("creator-no-longer-holder", { assignee: "Bình", createdById: "a" }),
  ],
};
const quick = [
  {
    id: "quick-one",
    title: "Quick",
    assigneeId: "b",
    assigneeName: "Bình",
    assignees: [
      { id: "a", name: "An" },
      { id: "b", name: "Bình" },
    ],
    creatorId: "c",
    dueDate: "2026-12-03",
    createdAt: "2026-12-02T02:00:00Z",
    completedAt: null,
  },
];
const items = calendarWork([board], quick, admin, "2026-12-04");
assert.equal(
  items.find((t) => t.id === "old-overdue").overdue,
  true,
  "Old overdue remains in current workload",
);
assert.equal(
  items.find((t) => t.id === "due-today").overdue,
  false,
  "Due today is not overdue",
);
assert.equal(
  items.find((t) => t.id === "legacy-done").overdue,
  false,
  "Completed tasks never count as overdue",
);
assert.equal(
  items.find((t) => t.id === "legacy-done").completedDate,
  "2026-12-01",
  "Recover legacy completion from history",
);
assert.equal(
  items.find((t) => t.id === "pending-handoff").status,
  "waiting",
  "Unaccepted relay stays waiting even in doing column",
);
assert.equal(
  items.find((t) => t.id === "accepted-handoff").status,
  "doing",
  "Accepted relay is work in progress",
);
assert.equal(
  items.find((t) => t.id === "unplanned").dueDate,
  undefined,
  "No artificial deadline for unscheduled work",
);
assert.equal(
  workload(items, days, "An").open,
  6,
  "Multi assigned tasks count once per person",
);
assert.equal(
  workload(items, days, "An").overdue,
  2,
  "Count overdue board and quick work",
);
assert.equal(
  workload(items, days, "An").lateDone,
  1,
  "Track completed late separately",
);
assert.equal(
  workload(items, getWeekDates("2026-12-04", -1), "An").done,
  0,
  "Completion belongs to its own week",
);
const own = calendarWork([board], quick, member, "2026-12-04");
assert.equal(
  own.some((t) => t.id === "private"),
  false,
  "Member cannot get unrelated tasks",
);
assert.equal(
  workload(own, days, "An").open,
  6,
  "Creator historical access does not inflate current assignments",
);
assert.equal(
  own.find((t) => t.id === "quick-one").href,
  "/quick-tasks?task=quick-one",
  "Secondary quick recipient can open conversation",
);
assert.equal(
  items.find((t) => t.id === "quick-one").href,
  undefined,
  "Nonparticipant admin cannot open participant-only conversation",
);
assert.equal(
  dateKey("2026-12-06T17:00:00Z"),
  "2026-12-07",
  "Use Vietnamese midnight boundary",
);
assert.equal(dateKey("invalid"), undefined, "Ignore invalid historical dates");
assert.equal(
  calendarWork([board], quick, null, "2026-12-04").length,
  0,
  "No unauthenticated report data",
);
console.log(
  "PASS: calendar workload, role visibility, shared recipients, legacy completion, overdue and VN week boundaries",
);
