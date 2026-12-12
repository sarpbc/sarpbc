import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const BUILD = "autobuild-2026-11-30-12-45";
const ARCHIVE = "ffmpeg-n8.1.3-1018-g945159fc5b-win64-lgpl-8.1";
const SHA256 = "a38f0e8a61686838186ac51e7b81afe3e23a5950b5e9346b38114689da8e02bc";

const target = path.resolve(
  import.meta.dirname,
  "../src-tauri/binaries/ffmpeg-x86_64-pc-windows-msvc.exe",
);

if (existsSync(target)) {
  process.exit(0);
}

const response = await fetch(
  `https://github.com/BtbN/FFmpeg-Builds/releases/download/${BUILD}/${ARCHIVE}.zip`,
);

if (!response.ok) {
  throw new Error(`ffmpeg download failed: ${response.status}`);
}

const archive = Buffer.from(await response.arrayBuffer());
const digest = createHash("sha256").update(archive).digest("hex");

if (digest !== SHA256) {
  throw new Error(`ffmpeg archive checksum mismatch: ${digest}`);
}

const workspace = mkdtempSync(path.join(tmpdir(), "clipper-ffmpeg-"));

writeFileSync(path.join(workspace, "ffmpeg.zip"), archive);

// WARNING: Git Bash puts GNU tar first on PATH, and only the Windows bsdtar reads zip archives.
execFileSync(
  path.join(process.env.SystemRoot ?? "C:/Windows", "System32", "tar.exe"),
  ["-xf", "ffmpeg.zip", `${ARCHIVE}/bin/ffmpeg.exe`],
  {
    cwd: workspace,
  },
);

mkdirSync(path.dirname(target), { recursive: true });

// WARNING: the temporary folder may sit on another drive than the repository, where a rename fails.
copyFileSync(path.join(workspace, ARCHIVE, "bin", "ffmpeg.exe"), target);

rmSync(workspace, { force: true, recursive: true });
