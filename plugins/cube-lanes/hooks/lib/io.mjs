// Small I/O helpers shared by the hooks. Nothing here may throw to the caller.
import { readFileSync, writeFileSync, mkdirSync, appendFileSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Read all of stdin and parse it as JSON. Returns {} on empty or bad input. */
export function readStdinJson() {
  try {
    const raw = readFileSync(0, "utf8");
    return raw.trim() ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

export function writeText(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text, "utf8");
}

export function exists(path) {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}

export function isDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/** Append one line to a log file, keeping the file under ~200 KB. Never throws. */
export function logLine(path, line) {
  try {
    mkdirSync(dirname(path), { recursive: true });
    let size = 0;
    try {
      size = statSync(path).size;
    } catch {}
    if (size > 200_000) writeFileSync(path, "", "utf8");
    appendFileSync(path, `${new Date().toISOString()} ${line}\n`, "utf8");
  } catch {}
}

/** True when the module at `metaUrl` is the script node was started with (not imported by a test). */
export function isMain(metaUrl) {
  try {
    const a = resolve(fileURLToPath(metaUrl));
    const b = resolve(process.argv[1] || "");
    return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  } catch {
    return false;
  }
}

/** Print a hook result as JSON on stdout. */
export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
}
