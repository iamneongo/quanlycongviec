/* eslint-disable @typescript-eslint/no-require-imports -- Loads the real TSX component for isolated regression rendering. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
let showAll = false;
const modules = {};
function load(name) {
  if (modules[name]) return modules[name];
  const filename = path.join(
    __dirname,
    "../src",
    name + (name.startsWith("components/") ? ".tsx" : ".ts"),
  );
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    require: (id) =>
      id === "react"
        ? { ...React, useState: () => [showAll, () => {}] }
        : id.startsWith("@/")
          ? load(id.slice(2))
          : require(id),
    Date,
    Intl,
    console,
  });
  return (modules[name] = exports);
}
const History = load("components/HandoffHistory").default;
const step = (index, active = false) => ({
  id: "h" + index,
  stepCode: "B" + index,
  assignee: "Người nhận " + index,
  departmentId: "d",
  note: "",
  documents: [
    {
      id: "doc",
      name: "Shared file.pdf",
      url: "/shared.pdf",
      type: "pdf",
      uploadedBy: "Người tải gốc",
    },
  ],
  subtasks: [
    { id: "s1", title: "Đầu việc A", completed: true },
    { id: "s2", title: "Đầu việc B", completed: false },
  ],
  startedAt: "2026-12-01T01:00:00Z",
  acceptedAt: "2026-12-01T02:00:00Z",
  completedAt: active ? undefined : "2026-12-02T03:00:00Z",
});
const render = (handoffs, more = {}) =>
  renderToStaticMarkup(
    React.createElement(History, {
      handoffs,
      departments: [
        { id: "d", name: "Phòng thiết kế", color: "blue", icon: "" },
      ],
      nowMs: Date.parse("2026-12-04T00:00:00Z"),
      completed: false,
      onPreview: () => {},
      ...more,
    }),
  );
const results = [];
function check(name, test) {
  try {
    test();
    results.push({ name, passed: true });
    console.log("PASS " + name);
  } catch (error) {
    results.push({ name, passed: false, error: error.message });
    console.log("FAIL " + name + ": " + error.message);
  }
}
check("Empty history has a usable empty state", () =>
  assert.match(render([]), /Chưa có lịch sử/),
);
for (const count of [1, 2, 3, 4, 13, 100])
  for (const expanded of [false, true])
    check(
      `${count} steps, showAll=${expanded}: current visible, historical steps ordered and bounded`,
      () => {
        showAll = expanded;
        const entries = Array.from({ length: count }, (_, i) =>
          step(i + 1, i === count - 1),
        );
        const html = render(entries);
        assert.match(html, new RegExp("B" + count));
        assert.equal(
          (html.match(/class="group\/step"/g) || []).length,
          expanded ? count - 1 : Math.min(3, count - 1),
        );
        assert.doesNotMatch(html, /<details[^>]* open/);
        if (count > 1) {
          const prior = html.slice(html.indexOf('class="group/history'));
          assert.ok(prior.indexOf("B" + (count - 1)) >= 0);
          if (count > 4 && !expanded)
            assert.match(
              html,
              new RegExp("Xem thêm " + (count - 4) + " bước trước"),
            );
        }
      },
    );
showAll = false;
check("Completed task labels final step correctly", () => {
  const html = render([step(1), step(2)], { completed: true });
  assert.equal((html.match(/Đã hoàn thành/g) || []).length, 1);
  assert.equal((html.match(/Đã chuyển/g) || []).length, 1);
});
check("Pending receipt is distinct from accepted step", () => {
  const entry = step(1, true);
  delete entry.acceptedAt;
  assert.match(render([entry]), /Chờ nhận việc/);
  assert.match(render([step(1, true)]), /Đang xử lý/);
});
check(
  "Historical checklist, uploader, result and revision remain available",
  () => {
    const html = render([
      {
        ...step(1),
        kind: "revision",
        note: "Ghi chú gốc",
        result: "Kết quả lượt cũ",
      },
      step(2, true),
    ]);
    for (const text of [
      "Ghi chú gốc",
      "Kết quả lượt cũ",
      "Yêu cầu chỉnh sửa",
      "Đầu việc A",
      "Đầu việc B",
      "Người tải gốc",
      "Shared file.pdf",
    ])
      assert.ok(html.includes(text), text);
  },
);
check("Current legacy note and result remain available", () => {
  const html = render([
    {
      ...step(1, true),
      note: "Ghi chú bước hiện tại",
      result: "Kết quả bước hiện tại",
    },
  ]);
  assert.ok(html.includes("Ghi chú bước hiện tại"));
  assert.ok(html.includes("Kết quả bước hiện tại"));
});
check("Missing department and legacy checklist do not crash", () => {
  const entry = step(1);
  delete entry.subtasks;
  assert.ok(render([entry], { departments: [] }).length > 0);
});
check("Legacy missing documents do not crash", () => {
  const entry = step(1);
  delete entry.documents;
  assert.ok(render([entry]).length > 0);
});
check("Invalid historical dates do not leak NaN or crash", () => {
  const entry = {
    ...step(1),
    startedAt: "invalid",
    completedAt: "invalid",
    acceptedAt: "invalid",
  };
  const html = render([entry]);
  assert.doesNotMatch(html, /NaN|Invalid Date/);
});
check(
  "Unbroken long names, file names, notes render without losing content",
  () => {
    const entry = {
      ...step(1),
      assignees: ["Tên".repeat(100), "Người nhận thứ hai", "Người nhận thứ ba"],
      note: "N".repeat(500),
      result: "R".repeat(500),
      documents: [
        {
          id: "long",
          name: "F".repeat(300) + ".pdf",
          url: "/long.pdf",
          uploadedBy: "Người tải",
        },
      ],
    };
    const html = render([entry, step(2, true)]);
    assert.ok(html.includes(entry.assignees[0]));
    assert.ok(html.includes(entry.documents[0].name));
  },
);
console.log(
  JSON.stringify({
    passed: results.filter((r) => r.passed).length,
    total: results.length,
  }),
);
if (process.env.HANDOFF_REPORT_PATH)
  fs.writeFileSync(
    process.env.HANDOFF_REPORT_PATH,
    JSON.stringify({ testedAt: new Date().toISOString(), results }, null, 2),
  );
if (results.some((r) => !r.passed)) process.exitCode = 1;
