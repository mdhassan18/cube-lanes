// Read-only git helpers. Every call has a timeout and returns null on any failure.
import { spawnSync, spawn } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { exists, isDir } from "./io.mjs";

const SKIP = new Set([
  "node_modules", ".venv", "venv", ".git", "dist", "build", "target", ".next",
  "HANDOFF-PACKAGE", "__pycache__", ".tox", ".cache", "vendor", "bower_components",
]);

export function git(cwd, args, timeout = 4000) {
  try {
    const r = spawnSync("git", args, {
      cwd,
      encoding: "utf8",
      timeout,
      windowsHide: true,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
    });
    if (r.error || r.status !== 0) return null;
    return r.stdout.replace(/\s+$/, "");
  } catch {
    return null;
  }
}

/** Repos at `root` and up to `depth` levels below it (monorepo folders, sibling repos). Max `limit`. */
export function discoverRepos(root, depth = 2, limit = 25) {
  const found = [];
  const walk = (dir, d) => {
    if (found.length >= limit) return;
    if (exists(join(dir, ".git"))) found.push(dir);
    if (d === 0) return;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (found.length >= limit) return;
      if (!e.isDirectory() || SKIP.has(e.name) || e.name.startsWith(".")) continue;
      walk(join(dir, e.name), d - 1);
    }
  };
  if (isDir(root)) walk(root, depth);
  return found;
}

/** Remove credentials from a remote URL (https://user:token@host → https://host). */
export function stripCreds(url) {
  return (url || "").replace(/(https?:\/\/)[^/@\s]+@/i, "$1");
}

/** Current branch name, or null when detached / not a repo. */
export function currentBranch(dir) {
  const b = git(dir, ["symbolic-ref", "--quiet", "--short", "HEAD"]);
  return b || null;
}

/** Async git (for parallel snapshots). Resolves to stdout or null. */
export function gitAsync(cwd, args, timeout = 8000) {
  return new Promise((res) => {
    try {
      const child = spawn("git", args, {
        cwd,
        windowsHide: true,
        env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
      });
      let out = "";
      const timer = setTimeout(() => {
        try { child.kill(); } catch {}
        res(null);
      }, timeout);
      child.stdout.setEncoding("utf8");
      child.stdout.on("data", (d) => (out += d));
      child.on("error", () => { clearTimeout(timer); res(null); });
      child.on("close", (code) => { clearTimeout(timer); res(code === 0 ? out.replace(/\s+$/, "") : null); });
    } catch {
      res(null);
    }
  });
}

/** Parse `git status --porcelain=v2 --branch` into branch info and "XY path" change lines. */
export function parseStatusV2(text) {
  const r = { oid: null, head: null, upstream: null, ahead: null, behind: null, changes: [] };
  for (const l of (text || "").split(/\r?\n/)) {
    if (!l) continue;
    if (l.startsWith("# branch.oid ")) r.oid = l.slice(13);
    else if (l.startsWith("# branch.head ")) r.head = l.slice(14);
    else if (l.startsWith("# branch.upstream ")) r.upstream = l.slice(18);
    else if (l.startsWith("# branch.ab ")) {
      const m = l.match(/\+(\d+) -(\d+)/);
      if (m) [r.ahead, r.behind] = [Number(m[1]), Number(m[2])];
    } else if (l.startsWith("1 ")) r.changes.push(`${l.slice(2, 4)} ${l.split(" ").slice(8).join(" ")}`);
    else if (l.startsWith("2 ")) r.changes.push(`${l.slice(2, 4)} ${l.split(" ").slice(9).join(" ").replace("\t", " <- ")}`);
    else if (l.startsWith("u ")) r.changes.push(`${l.slice(2, 4)} ${l.split(" ").slice(10).join(" ")}`);
    else if (l.startsWith("? ")) r.changes.push(`?? ${l.slice(2)}`);
  }
  return r;
}

/** Parallel, low-call-count repo state (4 git processes at once). */
export async function repoStateAsync(dir) {
  const [st, log, refs, remotes] = await Promise.all([
    gitAsync(dir, ["status", "--porcelain=v2", "--branch", "--untracked-files=normal"]),
    gitAsync(dir, ["log", "-8", "--format=%h %ad %s (%an)", "--date=short"]),
    gitAsync(dir, ["for-each-ref", "--sort=-committerdate", "--count=12", "--format=%(refname) %(objectname:short)", "refs/heads", "refs/stash"]),
    gitAsync(dir, ["config", "--get-regexp", "^remote\\..*\\.url$"]),
  ]);
  const s = parseStatusV2(st);
  const recent = log ? log.split(/\r?\n/) : [];
  const refLines = refs ? refs.split(/\r?\n/).filter(Boolean) : [];
  const sha = s.oid && s.oid !== "(initial)" ? s.oid.slice(0, 7) : null;
  return {
    path: dir,
    branch: s.head && s.head !== "(detached)" ? s.head : sha ? `(detached at ${sha})` : "(no commits)",
    head: recent[0] || "(no commits)",
    upstream: s.upstream,
    ahead: s.ahead,
    behind: s.behind,
    changes: s.changes.slice(0, 60),
    changeCount: s.changes.length,
    stashCount: refLines.some((l) => l.startsWith("refs/stash ")) ? 1 : 0,
    recent,
    remotes: remotes
      ? remotes.split(/\r?\n/).map((l) => {
          const m = l.match(/^remote\.(.+)\.url\s+(.*)$/);
          return m ? `${m[1]} ${stripCreds(m[2])}` : stripCreds(l);
        })
      : [],
    branches: refLines.filter((l) => l.startsWith("refs/heads/")).map((l) => l.replace(/^refs\/heads\//, "")),
  };
}

/** Run `fn` over items with at most `limit` running at once. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const worker = async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** A snapshot of one repo's state, without touching the network (sync; used by tools and tests). */
export function repoState(dir) {
  const branch = currentBranch(dir);
  const head = git(dir, ["log", "-1", "--format=%h %s (%cr, %an)"]);
  const sha = git(dir, ["rev-parse", "--short", "HEAD"]);
  const upstream = git(dir, ["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]);
  let ahead = null, behind = null;
  if (upstream) {
    const c = git(dir, ["rev-list", "--left-right", "--count", "@{u}...HEAD"]);
    if (c) [behind, ahead] = c.split(/\s+/).map(Number);
  }
  const porcelain = git(dir, ["status", "--porcelain=v1", "--untracked-files=normal"]) ?? "";
  const changes = porcelain ? porcelain.split(/\r?\n/).filter(Boolean) : [];
  const stash = git(dir, ["stash", "list"]);
  const recent = git(dir, ["log", "-8", "--format=%h %ad %s", "--date=short"]);
  const remotes = (git(dir, ["remote", "-v"]) || "")
    .split(/\r?\n/)
    .filter((l) => l.endsWith("(fetch)"))
    .map((l) => stripCreds(l.replace(/\s*\(fetch\)$/, "")));
  const branches = git(dir, ["for-each-ref", "--sort=-committerdate", "--count=10", "--format=%(refname:short) %(objectname:short)", "refs/heads"]);
  return {
    path: dir,
    branch: branch || (sha ? `(detached at ${sha})` : "(no commits)"),
    head: head || "(no commits)",
    upstream: upstream || null,
    ahead,
    behind,
    changes: changes.slice(0, 60),
    changeCount: changes.length,
    stashCount: stash ? stash.split(/\r?\n/).filter(Boolean).length : 0,
    recent: recent ? recent.split(/\r?\n/) : [],
    remotes,
    branches: branches ? branches.split(/\r?\n/) : [],
  };
}
