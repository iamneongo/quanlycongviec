import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  chown,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { officeExtensions } from "./filePreview";

const run = promisify(execFile);
const pending = new Map<string, Promise<string>>();
let queue: Promise<unknown> = Promise.resolve();
const cacheRoot = path.join(tmpdir(), "taskflow-office-previews");

export class PreviewError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function convert(source: string, extension: string, cacheFile: string) {
  const work = await mkdtemp(path.join(tmpdir(), "taskflow-convert-"));
  try {
    const input = path.join(work, `input.${extension}`);
    const profile = path.join(work, "profile");
    const user = path.join(profile, "user");
    await mkdir(user, { recursive: true });
    await copyFile(source, input);
    // Never run document macros or refresh external document links.
    await writeFile(
      path.join(user, "registrymodifications.xcu"),
      `<?xml version="1.0" encoding="UTF-8"?><oor:items xmlns:oor="http://openoffice.org/2001/registry"><item oor:path="/org.openoffice.Office.Common/Security/Scripting"><prop oor:name="MacroSecurityLevel" oor:op="fuse"><value>3</value></prop></item><item oor:path="/org.openoffice.Office.Calc/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item><item oor:path="/org.openoffice.Office.Writer/Content/Update"><prop oor:name="Link" oor:op="fuse"><value>0</value></prop></item></oor:items>`,
    );
    const unprivileged =
      process.platform !== "win32" && process.getuid?.() === 0;
    if (unprivileged) {
      for (const entry of [
        work,
        profile,
        user,
        path.join(user, "registrymodifications.xcu"),
        input,
      ])
        await chown(entry, 65534, 65534);
      await chmod(input, 0o600);
    }
    await run(
      process.env.LIBREOFFICE_BIN || "soffice",
      [
        `-env:UserInstallation=${pathToFileURL(profile).href}`,
        "--headless",
        "--nologo",
        "--nodefault",
        "--norestore",
        "--convert-to",
        "pdf",
        "--outdir",
        work,
        input,
      ],
      {
        timeout: 120_000,
        killSignal: "SIGKILL",
        maxBuffer: 1024 * 1024,
        ...(unprivileged ? { uid: 65534, gid: 65534 } : {}),
        env: {
          NODE_ENV: process.env.NODE_ENV || "production",
          PATH: process.env.PATH,
          SystemRoot: process.env.SystemRoot,
          HOME: work,
          TMPDIR: work,
          LANG: "C.UTF-8",
          SAL_USE_VCLPLUGIN: "gen",
        },
      },
    );
    const output = path.join(work, "input.pdf");
    const pdf = await readFile(output);
    if (!pdf.subarray(0, 5).equals(Buffer.from("%PDF-")))
      throw new Error("Invalid PDF output");
    await rename(output, cacheFile);
    return cacheFile;
  } catch (error) {
    console.error(
      "Office preview conversion failed:",
      error instanceof Error ? error.message : "unknown",
    );
    throw new PreviewError(
      "Không thể tạo bản xem trước. File có thể bị lỗi, có mật khẩu hoặc mất quá lâu để xử lý. Bạn vẫn có thể tải bản gốc.",
      422,
    );
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function getOfficePreview(filename: string): Promise<string> {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(filename))
    throw new PreviewError("Không tìm thấy tài liệu.", 404);
  const extension = path.extname(filename).slice(1).toLowerCase();
  if (!officeExtensions.has(extension))
    throw new PreviewError(
      "Định dạng này không cần chuyển đổi bản xem trước.",
      415,
    );
  const source = path.join(process.cwd(), "public", "uploads", filename);
  const file = await stat(source).catch(() => null);
  if (!file?.isFile()) throw new PreviewError("Không tìm thấy tài liệu.", 404);
  const key = createHash("sha256")
    .update(`${filename}:${file.size}:${file.mtimeMs}`)
    .digest("hex");
  await mkdir(cacheRoot, { recursive: true });
  const cached = path.join(cacheRoot, `${key}.pdf`);
  if ((await stat(cached).catch(() => null))?.isFile()) return cached;
  const existing = pending.get(key);
  if (existing) return existing;
  if (pending.size >= 8)
    throw new PreviewError(
      "Đang có nhiều tài liệu được xử lý. Vui lòng thử lại sau.",
      429,
    );
  // Serialize conversions so simultaneous viewers do not exhaust server memory.
  const job = queue
    .catch(() => {})
    .then(() => convert(source, extension, cached));
  pending.set(key, job);
  queue = job.catch(() => {});
  try {
    return await job;
  } finally {
    pending.delete(key);
  }
}
