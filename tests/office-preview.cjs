/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the actual preview service with a controlled converter process. */
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const ts = require("typescript");
const loaded = {};
let conversions = 0;
let active = 0;
let peak = 0;
function load(name) {
  if (loaded[name]) return loaded[name];
  const code = ts.transpileModule(
    require("node:fs").readFileSync(
      path.join(__dirname, "../src/lib", name + ".ts"),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        esModuleInterop: true,
      },
    },
  ).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    exports,
    Buffer,
    process,
    console,
    require: (id) => {
      if (id === "./filePreview") return load("filePreview");
      if (id === "node:child_process")
        return {
          execFile: (bin, args, options, cb) => {
            conversions++;
            active++;
            peak = Math.max(peak, active);
            (async () => {
              try {
                assert.equal(bin, process.env.LIBREOFFICE_BIN || "soffice");
                assert.equal(options.env.SESSION_SECRET, undefined);
                assert.equal(options.env.DATABASE_URL, undefined);
                assert.equal(options.killSignal, "SIGKILL");
                assert.ok(options.timeout > 0);
                const input = args[args.length - 1];
                const content = await fs.readFile(input, "utf8");
                await new Promise((resolve) => setTimeout(resolve, 15));
                if (content === "BROKEN") throw new Error("corrupt fixture");
                const out = args[args.indexOf("--outdir") + 1];
                await fs.writeFile(
                  path.join(out, "input.pdf"),
                  "%PDF-1.7\n" + content,
                );
                active--;
                cb(null, "converted", "");
              } catch (error) {
                active--;
                cb(error);
              }
            })();
          },
        };
      return require(id);
    },
  });
  return (loaded[name] = exports);
}
(async () => {
  const { officeExtensions, officePreviewUrl, fileExtension } =
    load("filePreview");
  const { getOfficePreview } = load("officePreview");
  assert.equal(officeExtensions.size, 10);
  assert.equal(fileExtension("REPORT.DOCX", "/irrelevant"), "docx");
  for (const invalid of [
    "https://example.com/a.docx",
    "/uploads/../secret.docx",
    "/uploads/%2e%2e.docx",
    "/etc/passwd",
  ])
    assert.equal(officePreviewUrl(invalid), null);
  assert.match(
    officePreviewUrl("/uploads/example.docx"),
    /^\/api\/files\/preview\?filename=/,
  );
  for (const [name, status] of [
    ["../secret.docx", 404],
    ["file.exe", 415],
    ["missing-office-qa.docx", 404],
  ])
    await assert.rejects(
      getOfficePreview(name),
      (error) => error.status === status,
    );
  const dir = path.join(process.cwd(), "public", "uploads");
  await fs.mkdir(dir, { recursive: true });
  const prefix = "qa-office-" + crypto.randomUUID();
  const inputs = [prefix + ".docx", prefix + ".xlsx", prefix + "-broken.pptx"];
  const outputs = new Set();
  try {
    await Promise.all(
      inputs.map((name, i) =>
        fs.writeFile(path.join(dir, name), i === 2 ? "BROKEN" : "fixture-" + i),
      ),
    );
    const same = await Promise.all([
      getOfficePreview(inputs[0]),
      getOfficePreview(inputs[0]),
    ]);
    same.forEach((p) => outputs.add(p));
    assert.equal(same[0], same[1]);
    assert.equal(conversions, 1);
    assert.equal(await getOfficePreview(inputs[0]), same[0]);
    assert.equal(conversions, 1);
    assert.equal(
      await fs.readFile(path.join(dir, inputs[0]), "utf8"),
      "fixture-0",
    );
    await fs.writeFile(path.join(dir, inputs[0]), "changed-original");
    const more = await Promise.all([
      getOfficePreview(inputs[0]),
      getOfficePreview(inputs[1]),
    ]);
    more.forEach((p) => outputs.add(p));
    assert.notEqual(more[0], same[0]);
    assert.equal(peak, 1);
    await assert.rejects(
      getOfficePreview(inputs[2]),
      (error) => error.status === 422,
    );
    // A failed conversion must not block the queue or leave a cached broken result.
    await fs.writeFile(path.join(dir, inputs[2]), "fixed");
    outputs.add(await getOfficePreview(inputs[2]));
    assert.equal(conversions, 5);
    console.log(
      "PASS office preview: 10 formats, local paths only, invalid/missing files, shared conversion, cache invalidation, one converter at a time, clean error/retry, original preserved and secrets excluded",
    );
  } finally {
    await Promise.all(
      [...inputs.map((name) => path.join(dir, name)), ...outputs].map((file) =>
        fs.rm(file, { force: true }),
      ),
    );
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
