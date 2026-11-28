// Unit tests for the cube-lanes hooks. Run: node --test plugins/cube-lanes/test
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, appendFileSync, utimesSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { splitSegments, words, commandWords } from "../hooks/lib/shell.mjs";
import { parseSettings, findProject, isInside, isSetUp } from "../hooks/lib/project.mjs";
import { stripCreds, discoverRepos, repoState } from "../hooks/lib/git.mjs";
import { evaluate, checkDelete, resolvePathWord, addedLines, scanAdded } from "../hooks/guard.mjs";
import { snapshot, copyIncremental, ensureExcluded } from "../hooks/snapshot.mjs";
import { buildContext } from "../hooks/session-start.mjs";

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), "..", "hooks");
const tmp = () => mkdtempSync(join(tmpdir(), "cube-lanes-test-"));
const g = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
  return r.stdout.trim();
};
function repo(dir, branch = "main") {
  mkdirSync(dir, { recursive: true });
  g(dir, "init", "-q", "-b", branch);
  g(dir, "config", "user.email", "t@example.com");
  g(dir, "config", "user.name", "Test");
  g(dir, "config", "commit.gpgsign", "false");
  writeFileSync(join(dir, "README.md"), "hello\n");
  g(dir, "add", ".");
  g(dir, "commit", "-q", "-m", "init");
  return dir;
}
const settings = (dir, body) => writeFileSync(join(dir, "CLAUDE.md"), `# P\n\n## cube-lanes settings\n${body}\n\n## Other\n- foo: bar\n`);
const ask = (out) => out?.hookSpecificOutput?.permissionDecision === "ask";
const run = (script, input, env = {}) =>
  spawnSync(process.execPath, [join(HOOKS, script)], { input: JSON.stringify(input), encoding: "utf8", env: { ...process.env, ...env } });

// ---------- shell parsing ----------
test("splitSegments handles operators and quotes", async () => {
  assert.deepEqual(splitSegments(`cd a && git push; echo "x;y" | cat`), ["cd a", "git push", `echo "x;y"`, "cat"]);
  assert.deepEqual(words(`git commit -m "a b" 'c d'`), ["git", "commit", "-m", "a b", "c d"]);
  assert.deepEqual(commandWords("FOO=1 sudo rm -rf x"), ["rm", "-rf", "x"]);
});

// ---------- settings / project ----------
test("parseSettings reads the block only", async () => {
  const s = parseSettings("# X\n## cube-lanes settings\n- start_gate: strict\n- `push_personal_branch`: free\n- banned_words: acme, secretco\n## Next\n- foo: bar\n");
  assert.equal(s.start_gate, "strict");
  assert.equal(s.push_personal_branch, "free");
  assert.equal(s.banned_words, "acme, secretco");
  assert.equal(s.foo, undefined);
});

test("findProject walks up to the set-up folder; unset folders are not set up", async () => {
  const root = tmp();
  settings(root, "- start_gate: relaxed");
  mkdirSync(join(root, "a", "b"), { recursive: true });
  const r = findProject(join(root, "a", "b"));
  assert.equal(r.setUp, true);
  assert.equal(r.root, root);
  const plain = tmp();
  assert.equal(findProject(plain).setUp, false);
  assert.equal(isSetUp(plain), false);
});

test("isInside is case-insensitive on Windows and exact on POSIX", async () => {
  assert.equal(isInside("C:\\Proj\\x", "c:\\proj", "win32"), true);
  assert.equal(isInside("C:\\Projects", "C:\\Proj", "win32"), false);
  assert.equal(isInside("/a/b/c", "/a/b", "linux"), true);
  assert.equal(isInside("/a/bc", "/a/b", "linux"), false);
});

// ---------- guard: push ----------
test("guard asks on push to main, force, delete, --all; personal branch depends on setting", async () => {
  const root = tmp();
  repo(root);
  const ev = (cmd) => evaluate({ tool_input: { command: cmd }, cwd: root }, {});
  assert.ok(ask(ev("git push origin main")));
  assert.ok(ask(ev("git push origin HEAD:master")));
  assert.ok(ask(ev("git push origin refs/heads/main")));
  assert.ok(ask(ev("git push")), "no refspec on main → main");
  assert.ok(ask(ev("git push --force origin feat")));
  assert.ok(ask(ev("git push -f origin feat")));
  assert.ok(ask(ev("git push --force-with-lease origin feat")));
  assert.ok(ask(ev("git push origin +feat")));
  assert.ok(ask(ev("git push origin :feat")));
  assert.ok(ask(ev("git push --delete origin feat")));
  assert.ok(ask(ev("git push --all origin")));
  assert.ok(ask(ev("git push origin feat")), "not set up → personal branch asks");

  settings(root, "- push_personal_branch: free\n- protected_branches: release, prod");
  assert.equal(ev("git push -u origin feat"), null, "free personal branch passes");
  assert.ok(ask(ev("git push origin main")), "main still asks");
  assert.ok(ask(ev("git push origin release")), "custom protected branch asks");
  assert.ok(ask(ev(`cd "${root}" && git -C . push origin prod`)));
});

test("guard: current-branch push resolves HEAD and upstream", async () => {
  const root = tmp();
  repo(root);
  settings(root, "- push_personal_branch: free");
  g(root, "checkout", "-q", "-b", "hassan/night");
  assert.equal(evaluate({ tool_input: { command: "git push origin HEAD" }, cwd: root }, {}), null);
  g(root, "checkout", "-q", "main");
  assert.ok(ask(evaluate({ tool_input: { command: "git push origin HEAD" }, cwd: root }, {})));
});

// ---------- guard: deletes ----------
test("guard asks on deletes outside the project, the root itself, and unknown variables", async () => {
  const root = tmp();
  settings(root, "- start_gate: relaxed");
  const ev = (cmd) => evaluate({ tool_input: { command: cmd }, cwd: root }, {});
  assert.equal(ev("rm -rf ./build"), null);
  assert.equal(ev("rm -rf build/*"), null);
  assert.equal(ev("Remove-Item -Recurse -Force .\\dist"), null);
  assert.ok(ask(ev("rm -rf ..")));
  assert.ok(ask(ev("rm -rf .")));
  assert.ok(ask(ev("rm -rf ~/Documents")));
  assert.ok(ask(ev("rm -rf $SOMEDIR")));
  assert.ok(ask(ev("Remove-Item -Path ..\\other -Recurse")));
  assert.ok(ask(ev("cd .. && rm -rf x")), "cd is followed");
  assert.equal(ev("rmdir /s /q sub"), null);
  assert.equal(ev("echo rm -rf /"), null, "only real commands count");
});

test("resolvePathWord converts Git Bash drive paths on Windows", async () => {
  assert.equal(resolvePathWord("/c/Users/x", "C:\\", "win32").toLowerCase(), "c:\\users\\x");
  assert.equal(checkDelete(["rm", "-rf", "/c/Windows/x"], "C:\\proj", "C:\\proj", "win32").length, 1);
});

test("guard asks on git reset --hard and git clean -f", async () => {
  const root = tmp();
  assert.ok(ask(evaluate({ tool_input: { command: "git reset --hard HEAD~1" }, cwd: root }, {})));
  assert.ok(ask(evaluate({ tool_input: { command: "git clean -fdx" }, cwd: root }, {})));
  assert.equal(evaluate({ tool_input: { command: "git clean -n" }, cwd: root }, {}), null);
});

// ---------- guard: commit scan ----------
test("commit scan finds secrets, banned words, local-only files and unwanted attribution", async () => {
  const root = tmp();
  repo(root);
  settings(root, "- banned_words: acmecorp");
  const ev = (cmd) => evaluate({ tool_input: { command: cmd }, cwd: root }, {});
  writeFileSync(join(root, "a.txt"), "ok line\n");
  g(root, "add", "a.txt");
  assert.equal(ev(`git commit -m "add a"`), null, "clean commit passes");

  writeFileSync(join(root, "cfg.js"), `const k = "AKIA${"ABCDEFGHIJKLMNOP"}";\n`);
  g(root, "add", "cfg.js");
  const out = ev(`git commit -m "cfg"`);
  assert.ok(ask(out));
  assert.match(out.hookSpecificOutput.permissionDecisionReason, /AWS access key at cfg\.js:1/);
  assert.doesNotMatch(out.hookSpecificOutput.permissionDecisionReason, /ABCDEFGHIJKLMNOP/, "value is never echoed");
  g(root, "reset", "-q");

  writeFileSync(join(root, "b.md"), "made for AcmeCorp\n");
  g(root, "add", "b.md");
  assert.match(ev(`git commit -m x`).hookSpecificOutput.permissionDecisionReason, /banned word/);
  g(root, "reset", "-q");

  mkdirSync(join(root, "HANDOFF-PACKAGE"), { recursive: true });
  writeFileSync(join(root, "HANDOFF-PACKAGE", "HANDOFF.md"), "x\n");
  g(root, "add", "-f", "HANDOFF-PACKAGE/HANDOFF.md");
  assert.match(ev(`git commit -m x`).hookSpecificOutput.permissionDecisionReason, /living handoff/);
  g(root, "reset", "-q");

  assert.ok(ask(ev(`git commit -m "x" -m "Co-Authored-By: Bot <b@x>"`)));
  settings(root, "- attribution: claude");
  assert.equal(ev(`git commit --allow-empty -m "x" -m "Co-Authored-By: Bot <b@x>"`), null);
});

test("commit -a scans unstaged tracked changes too", async () => {
  const root = tmp();
  repo(root);
  writeFileSync(join(root, "README.md"), "-----BEGIN OPENSSH PRIVATE KEY-----\n");
  assert.ok(ask(evaluate({ tool_input: { command: `git commit -am "x"` }, cwd: root }, {})));
});

test("addedLines tracks file and line numbers", async () => {
  const d = "+++ b/x.js\n@@ -0,0 +5,2 @@\n+a\n+b\n+++ b/y.js\n@@ -1 +9 @@\n+c\n";
  assert.deepEqual(addedLines(d).map((l) => `${l.file}:${l.line}`), ["x.js:5", "x.js:6", "y.js:9"]);
  assert.equal(scanAdded([{ file: "x", line: 1, text: `password = "hunter2hunter2"` }]).length, 1);
  assert.equal(scanAdded([{ file: "x", line: 1, text: `password = process.env.PASSWORD` }]).length, 0);
});

test("guard ignores non-shell input and never throws on junk", async () => {
  assert.equal(evaluate({}, {}), null);
  assert.equal(evaluate({ tool_input: { command: "" } }, {}), null);
  const r = run("guard.mjs", "not json at all");
  assert.equal(r.status, 0);
});

// ---------- snapshot ----------
test("snapshot skips folders that aren't set up and writes nothing", async () => {
  const root = tmp();
  repo(root);
  assert.deepEqual(await snapshot({ cwd: root }, {}), { skipped: "not set up" });
  assert.equal(existsSync(join(root, "HANDOFF-PACKAGE")), false);
});

test("snapshot saves git state of all repos, transcripts, memory, rules; excludes the package from git", async () => {
  const root = tmp();
  repo(root);
  repo(join(root, "services", "api"), "develop");
  mkdirSync(join(root, "node_modules", "dep"), { recursive: true });
  g(join(root, "node_modules", "dep"), "init", "-q");
  settings(root, "- start_gate: strict");
  writeFileSync(join(root, "dirty.txt"), "x");

  const tdir = tmp();
  const tp = join(tdir, "sess-1.jsonl");
  writeFileSync(tp, '{"a":1}\n');
  mkdirSync(join(tdir, "memory"));
  writeFileSync(join(tdir, "memory", "note.md"), "remember\n");
  mkdirSync(join(tdir, "sess-1", "subagents"), { recursive: true });
  writeFileSync(join(tdir, "sess-1", "subagents", "a.jsonl"), "{}\n");

  const res = await snapshot({ cwd: root, session_id: "sess-1", transcript_path: tp, hook_event_name: "Stop" }, {});
  assert.equal(res.ok, true);
  assert.equal(res.repos, 2, "node_modules repos are skipped");
  const auto = join(root, "HANDOFF-PACKAGE", "auto");
  const md = readFileSync(join(auto, "state.md"), "utf8");
  assert.match(md, /services\/api/);
  assert.match(md, /Branch: `develop`/);
  assert.match(md, /dirty\.txt/);
  assert.equal(readFileSync(join(auto, "transcripts", "sess-1.jsonl"), "utf8"), '{"a":1}\n');
  assert.ok(existsSync(join(auto, "transcripts", "sess-1", "subagents", "a.jsonl")));
  assert.ok(existsSync(join(auto, "memory", "note.md")));
  assert.ok(existsSync(join(auto, "rules", "project-CLAUDE.md")));
  assert.ok(JSON.parse(readFileSync(join(auto, "sessions.json"), "utf8"))["sess-1"]);
  const excl = readFileSync(join(root, ".git", "info", "exclude"), "utf8");
  assert.match(excl, /\/HANDOFF-PACKAGE\//);
  assert.match(excl, /^\/CLAUDE\.md$/m, "untracked CLAUDE.md is kept out of git");
  assert.match(excl, /^\/\.claude\/$/m);
  assert.doesNotMatch(g(root, "status", "--porcelain"), /CLAUDE\.md/);
  assert.doesNotMatch(g(root, "status", "--porcelain"), /HANDOFF-PACKAGE/);

  // Incremental transcript copy on the next turn.
  appendFileSync(tp, '{"b":2}\n');
  await snapshot({ cwd: root, session_id: "sess-1", transcript_path: tp, hook_event_name: "Stop" }, {});
  assert.equal(readFileSync(join(auto, "transcripts", "sess-1.jsonl"), "utf8"), '{"a":1}\n{"b":2}\n');
  // exclude line added only once
  await snapshot({ cwd: root, hook_event_name: "Stop" }, {});
  assert.equal(readFileSync(join(root, ".git", "info", "exclude"), "utf8").match(/HANDOFF-PACKAGE/g).length, 1);
});

test("snapshot works in a non-git set-up folder and with detached HEAD / no commits", async () => {
  const plain = tmp();
  settings(plain, "- start_gate: relaxed");
  assert.equal((await snapshot({ cwd: plain }, {})).ok, true);
  assert.match(readFileSync(join(plain, "HANDOFF-PACKAGE", "auto", "state.md"), "utf8"), /No git repositories/);

  const root = tmp();
  repo(root);
  settings(root, "- start_gate: relaxed");
  g(root, "checkout", "-q", "--detach");
  const empty = join(root, "empty");
  mkdirSync(empty);
  g(empty, "init", "-q");
  assert.equal((await snapshot({ cwd: root }, {})).ok, true);
  const md = readFileSync(join(root, "HANDOFF-PACKAGE", "auto", "state.md"), "utf8");
  assert.match(md, /detached at/);
  assert.match(md, /no commits/);
});

test("snapshot respects a fresh lock (two sessions at once) and ignores a stale one", async () => {
  const root = tmp();
  settings(root, "- start_gate: relaxed");
  const lock = join(root, "HANDOFF-PACKAGE", "auto", ".lock");
  mkdirSync(dirname(lock), { recursive: true });
  writeFileSync(lock, "1");
  assert.deepEqual(await snapshot({ cwd: root }, {}), { skipped: "locked" });
  const old = new Date(Date.now() - 120_000);
  utimesSync(lock, old, old);
  assert.equal((await snapshot({ cwd: root }, {})).ok, true);
  assert.equal(existsSync(lock), false);
});

test("copyIncremental: full copy when the source shrank (rewritten file)", async () => {
  const d = tmp();
  const s = join(d, "s"), t = join(d, "t");
  writeFileSync(s, "abcdef");
  assert.equal(copyIncremental(s, t), "full");
  assert.equal(copyIncremental(s, t), "same");
  writeFileSync(s, "xy");
  assert.equal(copyIncremental(s, t), "full");
  assert.equal(readFileSync(t, "utf8"), "xy");
});

test("stripCreds removes tokens from remote URLs", async () => {
  assert.equal(stripCreds("https://user:ghp_secret@github.com/o/r.git"), "https://github.com/o/r.git");
  assert.equal(stripCreds("git@github.com:o/r.git"), "git@github.com:o/r.git");
});

test("snapshot hook process exits 0 even on bad input", async () => {
  const r = run("snapshot.mjs", "garbage");
  assert.equal(r.status, 0);
});

// ---------- session start ----------
test("session-start: core always; resume instructions only on startup/clear with a handoff", async () => {
  const root = tmp();
  settings(root, "- start_gate: strict");
  mkdirSync(join(root, "HANDOFF-PACKAGE"));
  writeFileSync(join(root, "HANDOFF-PACKAGE", "HANDOFF.md"), "# H\n");
  const start = buildContext({ source: "startup", cwd: root }, {});
  assert.match(start, /cube-lanes: how we work/);
  assert.match(start, /This project has a living handoff/);
  assert.doesNotMatch(start, /\$\{CLAUDE_PLUGIN_ROOT\}/, "plugin root is substituted");
  assert.match(buildContext({ source: "clear", cwd: root }, {}), /This project has a living handoff/);
  assert.doesNotMatch(buildContext({ source: "resume", cwd: root }, {}), /This project has a living handoff/);
  assert.match(buildContext({ source: "compact", cwd: root }, {}), /compacted/);
});

test("session-start: missing start_gate gives a hard stop note; set gate gives none", async () => {
  const a = tmp();
  settings(a, "- updates: 30m");
  assert.match(buildContext({ source: "startup", cwd: a }, {}), /START GATE NOT SET/);
  const b = tmp();
  const nb = buildContext({ source: "startup", cwd: b }, {});
  assert.match(nb, /START GATE NOT SET/);
  assert.match(nb, /kickoff/);
  const c = tmp();
  settings(c, "- start_gate: relaxed");
  assert.doesNotMatch(buildContext({ source: "startup", cwd: c }, {}), /START GATE NOT SET/);
});

test("snapshot never hides a CLAUDE.md the repo tracks", async () => {
  const root = tmp();
  repo(root);
  settings(root, "- start_gate: relaxed");
  g(root, "add", "CLAUDE.md");
  g(root, "commit", "-q", "-m", "track claude");
  await snapshot({ cwd: root }, {});
  assert.doesNotMatch(readFileSync(join(root, ".git", "info", "exclude"), "utf8"), /^\/CLAUDE\.md$/m);
});

test("session-start hook process emits valid JSON and stays small", async () => {
  const r = run("session-start.mjs", { source: "startup", cwd: tmp() });
  assert.equal(r.status, 0);
  const out = JSON.parse(r.stdout);
  assert.equal(out.hookSpecificOutput.hookEventName, "SessionStart");
  const chars = out.hookSpecificOutput.additionalContext.length;
  assert.ok(chars < 5200, `start-up context is ${chars} chars (~${Math.round(chars / 4)} tokens)`);
});

test("hooks.json commands degrade safely when node is missing (non-blocking exit code)", async () => {
  // A missing `node` makes the shell exit 127 (or 9009 on cmd); Claude Code treats any code other than 2 as non-blocking.
  const r = spawnSync("node-does-not-exist-xyz", [], { shell: true });
  assert.notEqual(r.status, 2);
});

test("snapshot of 12 repos finishes quickly (parallel git)", async () => {
  const root = tmp();
  settings(root, "- start_gate: relaxed");
  for (let i = 0; i < 12; i++) repo(join(root, `r${i}`));
  const t = Date.now();
  const res = await snapshot({ cwd: root }, {});
  assert.equal(res.repos, 12);
  assert.ok(Date.now() - t < 15000, `took ${Date.now() - t} ms`);
});

test("snapshot hook returns at once and the detached child writes the state", async () => {
  const root = tmp();
  settings(root, "- start_gate: relaxed");
  repo(root);
  const t = Date.now();
  const r = run("snapshot.mjs", { cwd: root, hook_event_name: "Stop", last_assistant_message: "x".repeat(100000) });
  assert.equal(r.status, 0);
  assert.ok(Date.now() - t < 3000, "hook itself is fast");
  const state = join(root, "HANDOFF-PACKAGE", "auto", "state.md");
  for (let i = 0; i < 100 && !existsSync(state); i++) await new Promise((res) => setTimeout(res, 200));
  assert.ok(existsSync(state), "child wrote state.md");
});
