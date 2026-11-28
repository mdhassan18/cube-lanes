// Stop / PreCompact / SessionEnd: save the machine state of a set-up project into HANDOFF-PACKAGE/auto/.
// Zero model tokens. Never fails the turn: every error is swallowed and logged.
import { join, dirname, relative, basename } from "node:path";
import { homedir } from "node:os";
import {
  statSync, openSync, readSync, closeSync, appendFileSync, copyFileSync,
  mkdirSync, readdirSync, writeFileSync, unlinkSync, readFileSync,
} from "node:fs";
import { readStdinJson, readText, writeText, exists, isDir, logLine, isMain } from "./lib/io.mjs";
import { findProject, PACKAGE_DIR, isInside } from "./lib/project.mjs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { discoverRepos, repoStateAsync, mapLimit, git } from "./lib/git.mjs";

const LOCK_STALE_MS = 30_000;

/** Copy src → dst, appending only the new bytes when dst is a prefix (append-only transcripts). */
export function copyIncremental(src, dst) {
  const s = statSync(src);
  let d = null;
  try {
    d = statSync(dst);
  } catch {}
  mkdirSync(dirname(dst), { recursive: true });
  if (!d || d.size > s.size) {
    copyFileSync(src, dst);
    return "full";
  }
  if (d.size === s.size) return "same";
  const fd = openSync(src, "r");
  try {
    const len = s.size - d.size;
    const buf = Buffer.alloc(Math.min(len, 64 * 1024 * 1024));
    let pos = d.size;
    while (pos < s.size) {
      const n = readSync(fd, buf, 0, Math.min(buf.length, s.size - pos), pos);
      if (n <= 0) break;
      appendFileSync(dst, buf.subarray(0, n));
      pos += n;
    }
  } finally {
    closeSync(fd);
  }
  return "append";
}

/** Copy a small file only when it changed (size or mtime). */
function copyIfChanged(src, dst) {
  try {
    const s = statSync(src);
    let d = null;
    try {
      d = statSync(dst);
    } catch {}
    if (d && d.size === s.size && d.mtimeMs >= s.mtimeMs) return false;
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(src, dst);
    return true;
  } catch {
    return false;
  }
}

function copyDir(srcDir, dstDir, { incremental = false, max = 200 } = {}) {
  if (!isDir(srcDir)) return 0;
  let n = 0;
  const walk = (s, d) => {
    let entries = [];
    try {
      entries = readdirSync(s, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (n >= max) return;
      const sp = join(s, e.name), dp = join(d, e.name);
      if (e.isDirectory()) walk(sp, dp);
      else if (e.isFile()) {
        try {
          incremental ? copyIncremental(sp, dp) : copyIfChanged(sp, dp);
          n++;
        } catch {}
      }
    }
  };
  walk(srcDir, dstDir);
  return n;
}

/** Make sure git never picks up the package: add it to .git/info/exclude of the repo that contains it. */
export function ensureExcluded(root) {
  // --show-prefix is the path of `root` inside its repo ("" at the top); avoids short/long path mismatches on Windows.
  const prefix = git(root, ["rev-parse", "--show-prefix"]);
  if (prefix === null) return false;
  const gitDir = git(root, ["rev-parse", "--absolute-git-dir"]);
  if (!gitDir) return false;
  const p = prefix.replace(/\\/g, "/");
  // The package always; local Claude files only while the repo doesn't track them (never hide tracked files).
  const wanted = [`/${p}${PACKAGE_DIR}/`];
  for (const [name, pattern] of [["CLAUDE.md", "CLAUDE.md"], ["CLAUDE.local.md", "CLAUDE.local.md"], ["AGENTS.md", "AGENTS.md"], [".claude", ".claude/"]]) {
    const tracked = git(root, ["ls-files", "--", name]);
    if (tracked === "") wanted.push(`/${p}${pattern}`);
  }
  const file = join(gitDir, "info", "exclude");
  const cur = readText(file) || "";
  const have = new Set(cur.split(/\r?\n/));
  const add = wanted.filter((l) => !have.has(l));
  if (!add.length) return false;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${cur && !cur.endsWith("\n") ? "\n" : ""}# cube-lanes: local-only files\n${add.join("\n")}\n`);
  return true;
}

function fmtRepo(r, root) {
  const rel = relative(root, r.path) || ".";
  const sync = r.upstream
    ? `${r.upstream} (ahead ${r.ahead ?? "?"}, behind ${r.behind ?? "?"}; as of last fetch)`
    : "no upstream";
  const lines = [
    `### ${rel.replace(/\\/g, "/")}`,
    `- Branch: \`${r.branch}\` → ${sync}`,
    `- HEAD: ${r.head}`,
    `- Uncommitted: ${r.changeCount}${r.stashCount ? `; stashes: ${r.stashCount}` : ""}`,
  ];
  if (r.remotes.length) lines.push(`- Remotes: ${r.remotes.join("; ")}`);
  if (r.changes.length) lines.push("```", ...r.changes, r.changeCount > r.changes.length ? `… ${r.changeCount - r.changes.length} more` : "", "```");
  if (r.recent.length) lines.push("- Recent commits:", ...r.recent.map((c) => `  - ${c}`));
  if (r.branches.length) lines.push(`- Local branches: ${r.branches.join(", ")}`);
  return lines.filter((l) => l !== "").join("\n");
}

export async function snapshot(input, env = process.env) {
  const { root, setUp } = findProject(input.cwd || process.cwd(), env.CLAUDE_PROJECT_DIR);
  if (!setUp) return { skipped: "not set up" };

  const pkg = join(root, PACKAGE_DIR);
  const auto = join(pkg, "auto");
  const log = join(auto, ".snapshot.log");
  const lock = join(auto, ".lock");
  mkdirSync(auto, { recursive: true });

  // Two sessions at once: let the other one finish.
  try {
    const age = Date.now() - statSync(lock).mtimeMs;
    if (age < LOCK_STALE_MS) return { skipped: "locked" };
  } catch {}
  writeFileSync(lock, String(process.pid));

  try {
    const started = Date.now();
    const event = input.hook_event_name || "manual";
    ensureExcluded(root);

    // 1. Git state of every repo in the project (no network).
    const repos = await mapLimit(discoverRepos(root), 6, repoStateAsync);
    const now = new Date();
    const state = {
      savedAt: now.toISOString(),
      event,
      sessionId: input.session_id || null,
      projectRoot: root,
      repos,
    };
    writeText(join(auto, "state.json"), JSON.stringify(state, null, 2));
    const md = [
      `# Machine state (saved automatically, ${now.toISOString()}, on ${event})`,
      "",
      `Project: \`${root}\` · Session: \`${input.session_id || "?"}\``,
      "Written by the cube-lanes snapshot hook after every turn. Ahead/behind counts are as of the last `git fetch`.",
      "",
      repos.length ? repos.map((r) => fmtRepo(r, root)).join("\n\n") : "_No git repositories in this project._",
      "",
    ].join("\n");
    writeText(join(auto, "state.md"), md);

    // 2. Transcripts: the session's own file and its subagents (raw, as-is; folder is git-ignored).
    const tp = input.transcript_path;
    if (tp && exists(tp)) {
      const sid = input.session_id || basename(tp, ".jsonl");
      copyIncremental(tp, join(auto, "transcripts", `${sid}.jsonl`));
      const sub = join(dirname(tp), sid, "subagents");
      copyDir(sub, join(auto, "transcripts", sid, "subagents"), { incremental: true });

      // 3. Claude's memory notes for this project (stored next to the transcripts).
      copyDir(join(dirname(tp), "memory"), join(auto, "memory"));
    }

    // 4. Rules in force: project + repo CLAUDE.md/AGENTS.md, user CLAUDE.md, launch configs.
    const rules = join(auto, "rules");
    const ruleFiles = [
      [join(homedir(), ".claude", "CLAUDE.md"), "user-CLAUDE.md"],
      [join(root, "CLAUDE.md"), "project-CLAUDE.md"],
      [join(root, "CLAUDE.local.md"), "project-CLAUDE.local.md"],
      [join(root, ".claude", "CLAUDE.md"), "project-.claude-CLAUDE.md"],
      [join(root, ".claude", "launch.json"), "project-launch.json"],
      [join(root, "AGENTS.md"), "project-AGENTS.md"],
    ];
    for (const r of repos) {
      const tag = (relative(root, r.path) || "root").replace(/[\\/]/g, "__");
      for (const f of ["CLAUDE.md", "AGENTS.md", join(".claude", "launch.json")]) {
        ruleFiles.push([join(r.path, f), `repo-${tag}-${f.replace(/[\\/]/g, "_")}`]);
      }
    }
    for (const [src, name] of ruleFiles) if (exists(src)) copyIfChanged(src, join(rules, name));

    // 5. Session index: which sessions worked here and where their transcripts are.
    const idxFile = join(auto, "sessions.json");
    let idx = {};
    try {
      idx = JSON.parse(readFileSync(idxFile, "utf8"));
    } catch {}
    if (input.session_id) {
      const e = idx[input.session_id] || { firstSeen: now.toISOString() };
      Object.assign(e, { lastSeen: now.toISOString(), lastEvent: event, transcript: tp || e.transcript, cwd: input.cwd || e.cwd });
      idx[input.session_id] = e;
      writeText(idxFile, JSON.stringify(idx, null, 2));
    }

    logLine(log, `ok ${event} repos=${repos.length} ${Date.now() - started}ms`);
    return { ok: true, repos: repos.length, ms: Date.now() - started };
  } catch (e) {
    logLine(log, `error ${e && e.message}`);
    return { error: String(e && e.message) };
  } finally {
    try {
      unlinkSync(lock);
    } catch {}
  }
}

// As a hook: hand the work to a detached child and return at once, so the user never waits.
// The child gets only the fields it needs (the Stop payload can hold a long last message).
if (isMain(import.meta.url)) {
  if (process.env.CUBE_LANES_SNAPSHOT_CHILD === "1") {
    let input = {};
    try {
      input = JSON.parse(process.env.CUBE_LANES_INPUT || "{}");
    } catch {}
    snapshot(input)
      .catch(() => {})
      .finally(() => process.exit(0));
  } else {
    try {
      const i = readStdinJson();
      const slim = {
        cwd: i.cwd, session_id: i.session_id, transcript_path: i.transcript_path,
        hook_event_name: i.hook_event_name, trigger: i.trigger, reason: i.reason,
      };
      if (process.env.CUBE_LANES_SNAPSHOT_SYNC === "1") {
        await snapshot(slim);
      } else {
        const child = spawn(process.execPath, [fileURLToPath(import.meta.url)], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
          env: { ...process.env, CUBE_LANES_SNAPSHOT_CHILD: "1", CUBE_LANES_INPUT: JSON.stringify(slim) },
        });
        child.unref();
      }
    } catch {}
    process.exit(0);
  }
}
