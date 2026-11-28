// Finding the project, reading its cube-lanes settings, and deciding whether it is "set up".
import { join, resolve, dirname, parse, sep } from "node:path";
import { homedir } from "node:os";
import { readText, exists } from "./io.mjs";

export const PACKAGE_DIR = "HANDOFF-PACKAGE";
export const SETTINGS_HEADING = /^##\s+cube-lanes settings\s*$/im;

const CLAUDE_FILES = ["CLAUDE.md", join(".claude", "CLAUDE.md"), "CLAUDE.local.md"];

/** Normalise a path for comparisons (case-insensitive on Windows). */
export function norm(p, platform = process.platform) {
  let r = resolve(p);
  if (r.length > 1 && (r.endsWith("/") || r.endsWith("\\"))) r = r.slice(0, -1);
  return platform === "win32" ? r.toLowerCase().replace(/\//g, "\\") : r;
}

/** True when `child` is `parent` or inside it. */
export function isInside(child, parent, platform = process.platform) {
  const c = norm(child, platform);
  const p = norm(parent, platform);
  if (c === p) return true;
  const s = platform === "win32" ? "\\" : sep;
  return c.startsWith(p.endsWith(s) ? p : p + s);
}

function hasSettings(dir) {
  for (const f of CLAUDE_FILES) {
    const t = readText(join(dir, f));
    if (t && SETTINGS_HEADING.test(t)) return true;
  }
  return false;
}

/** A folder is set up when it has a living handoff or a cube-lanes settings block. */
export function isSetUp(dir) {
  return exists(join(dir, PACKAGE_DIR, "HANDOFF.md")) || hasSettings(dir);
}

/**
 * Find the project root: walk up from `start` to the nearest set-up folder.
 * Never walks above the home folder or the drive root. Falls back to `fallback` (or `start`).
 * Returns { root, setUp }.
 */
export function findProject(start, fallback) {
  const home = norm(homedir());
  let dir = resolve(start || process.cwd());
  for (let i = 0; i < 12; i++) {
    const n = norm(dir);
    if (n === home) break;
    if (isSetUp(dir)) return { root: dir, setUp: true };
    const up = dirname(dir);
    if (up === dir || dir === parse(dir).root) break;
    dir = up;
  }
  const root = resolve(fallback || start || process.cwd());
  return { root, setUp: norm(root) !== home && isSetUp(root) };
}

/** Parse the `## cube-lanes settings` block into { key: value } (keys lower-case). */
export function parseSettings(text) {
  const out = {};
  if (!text) return out;
  const m = text.match(SETTINGS_HEADING);
  if (!m) return out;
  const after = text.slice(m.index + m[0].length);
  const end = after.search(/^#{1,2}\s/m);
  const block = end === -1 ? after : after.slice(0, end);
  for (const line of block.split(/\r?\n/)) {
    const kv = line.match(/^\s*[-*]?\s*`?([A-Za-z_][\w-]*)`?\s*:\s*(.*?)\s*$/);
    if (kv) out[kv[1].toLowerCase()] = kv[2].replace(/^`|`$/g, "");
  }
  return out;
}

export function readSettings(root) {
  for (const f of CLAUDE_FILES) {
    const t = readText(join(root, f));
    if (t && SETTINGS_HEADING.test(t)) return parseSettings(t);
  }
  return {};
}

/** Split a comma list setting ("a, b, c") into trimmed non-empty items. */
export function listSetting(v) {
  return (v || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
