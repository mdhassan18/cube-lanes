// PreToolUse (shell tools): ASK, never silently block, before
//  - git push to main/master (or a protected branch), force-push, remote deletes, --all/--mirror,
//    and any push when the project hasn't said personal-branch pushes are free;
//  - deleting files outside the project, or the project root itself;
//  - git reset --hard / git clean -f (lose uncommitted work);
//  - git commit with secret-looking values, banned words, local-only files, or a Co-Authored-By line
//    the project hasn't asked for.
import { resolve, join, isAbsolute } from "node:path";
import { homedir } from "node:os";
import { readStdinJson, emit, isMain } from "./lib/io.mjs";
import { findProject, readSettings, listSetting, isInside, norm, PACKAGE_DIR } from "./lib/project.mjs";
import { git, currentBranch } from "./lib/git.mjs";
import { splitSegments, commandWords, cmdName } from "./lib/shell.mjs";

// Machine-format secret patterns only.
export const SECRET_PATTERNS = [
  ["private key", /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY-----/],
  ["AWS access key", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/],
  ["Anthropic key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["OpenAI-style key", /\bsk-(?:proj-)?[A-Za-z0-9]{32,}\b/],
  ["Slack token", /\bxox[abposr]-[A-Za-z0-9-]{10,}/],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["Azure/SAS signature", /\bsig=[A-Za-z0-9%+/=]{30,}/],
  ["JWT", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ["password/secret assignment", /\b(?:password|passwd|pwd|secret|client_secret|api[_-]?key|access[_-]?token|auth[_-]?token)\b["']?\s*[:=]\s*["'][^"'\s$<>{}]{8,}["']/i],
  ["credentials in URL", /\b[a-z][a-z0-9+.-]*:\/\/[^/\s:@]+:[^/\s:@]{6,}@/i],
];

const LOCAL_ONLY_FILE = [
  [new RegExp(`(^|/)${PACKAGE_DIR}/`), "living handoff package (local only, may hold raw transcripts)"],
  [/(^|\/)\.env(\.(?!example$|sample$|template$)[^/]+)?$/, ".env file"],
  [/(^|\/)(id_rsa|id_ed25519|id_ecdsa)$|\.pem$|\.p12$|\.pfx$/, "key file"],
  [/(^|\/)\.claude\/settings\.local\.json$/, "local Claude settings"],
];

const DEFAULT_PROTECTED = ["main", "master"];

function gitArgs(w) {
  // w[0] is git. Returns { dir: -C path or null, sub, args }.
  let i = 1, dir = null;
  while (i < w.length && w[i].startsWith("-")) {
    if (w[i] === "-C" && w[i + 1]) {
      dir = w[i + 1];
      i += 2;
    } else if (w[i] === "-c" || w[i] === "--git-dir" || w[i] === "--work-tree" || w[i] === "--namespace") i += 2;
    else i += 1;
  }
  return { dir, sub: w[i] || "", args: w.slice(i + 1) };
}

function branchOf(ref) {
  return ref.replace(/^\+/, "").replace(/^refs\/heads\//, "");
}

export function checkPush(args, repoDir, settings) {
  const reasons = [];
  const protectedBranches = [...DEFAULT_PROTECTED, ...listSetting(settings.protected_branches)];
  const flags = args.filter((a) => a.startsWith("-"));
  const pos = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("-")) {
      if (["-o", "--push-option", "--repo", "--receive-pack", "--exec"].includes(a)) i++;
      continue;
    }
    pos.push(a);
  }
  if (flags.some((f) => /^(-f|--force|--force-with-lease.*|--force-if-includes)$/.test(f) || /^-[a-z]*f[a-z]*$/.test(f) && !f.startsWith("--")))
    reasons.push("force-push");
  if (flags.some((f) => f === "--mirror" || f === "--all" || f === "--branches")) reasons.push("pushes all branches");
  if (flags.some((f) => f === "--delete" || f === "-d" || f === "--prune")) reasons.push("deletes remote branches");

  const refspecs = pos.slice(1);
  let targets = [];
  if (refspecs.length === 0) {
    const up = git(repoDir, ["rev-parse", "--abbrev-ref", "@{u}"]);
    const cur = currentBranch(repoDir);
    targets = [up ? up.replace(/^[^/]+\//, "") : cur || "(current branch)"];
  } else {
    for (const r of refspecs) {
      if (r.startsWith("+")) reasons.push(`force refspec ${r}`);
      if (r.startsWith(":")) reasons.push(`deletes remote branch ${r.slice(1)}`);
      const [src, dst] = r.includes(":") ? r.split(":") : [r, r];
      let t = branchOf(dst || src);
      if (t === "HEAD") t = currentBranch(repoDir) || "HEAD";
      if (t) targets.push(t);
    }
  }
  const prot = targets.filter((t) => protectedBranches.includes(t));
  if (prot.length) reasons.push(`pushes to protected branch ${prot.join(", ")}`);
  if (!reasons.length && (settings.push_personal_branch || "").toLowerCase() !== "free") {
    reasons.push(`push to ${targets.join(", ")} (project setting push_personal_branch is not "free")`);
  }
  return reasons;
}

/** Turn a path word into an absolute path; null when it can't be known (variables, globs at top). */
export function resolvePathWord(word, cwd, platform = process.platform) {
  let p = word;
  const home = homedir();
  p = p.replace(/^~(?=$|[\\/])/, home)
    .replace(/^\$HOME(?=$|[\\/])/, home)
    .replace(/^\$env:USERPROFILE(?=$|[\\/])/i, home)
    .replace(/^%USERPROFILE%(?=$|[\\/])/i, home);
  if (/[$%`]/.test(p)) return null;
  if (platform === "win32") {
    const m = p.match(/^\/([a-zA-Z])(\/.*)?$/); // Git Bash /c/Users/...
    if (m) p = `${m[1].toUpperCase()}:${(m[2] || "/").replace(/\//g, "\\")}`;
  }
  // Wildcards: judge by the folder part.
  const wild = p.search(/[*?[]/);
  if (wild !== -1) {
    const cut = Math.max(p.lastIndexOf("/", wild), p.lastIndexOf("\\", wild));
    p = cut <= 0 ? "." : p.slice(0, cut);
  }
  return isAbsolute(p) ? resolve(p) : resolve(cwd, p);
}

const DELETE_CMDS = new Set(["rm", "rmdir", "rd", "del", "erase", "remove-item", "ri", "unlink", "shred"]);
const PS_PARAMS_WITH_VALUE = new Set(["-path", "-literalpath", "-filter", "-include", "-exclude", "-credential"]);

export function checkDelete(w, cwd, root, platform = process.platform) {
  const name = cmdName(w[0]);
  if (!DELETE_CMDS.has(name)) return [];
  const paths = [];
  for (let i = 1; i < w.length; i++) {
    const a = w[i];
    const lower = a.toLowerCase();
    if (PS_PARAMS_WITH_VALUE.has(lower)) {
      if (lower === "-path" || lower === "-literalpath") paths.push(w[i + 1]);
      i++;
      continue;
    }
    if (a === "--") {
      paths.push(...w.slice(i + 1));
      break;
    }
    if (/^-/.test(a) || /^\/[a-z]$/i.test(a)) continue; // flags (-rf, -Recurse, /s, /q)
    paths.push(a);
  }
  const reasons = [];
  for (const raw of paths.filter(Boolean)) {
    for (const part of raw.split(",")) {
      if (!part) continue;
      const abs = resolvePathWord(part, cwd, platform);
      if (!abs) reasons.push(`deletes ${part} (path uses a variable; can't tell where it points)`);
      else if (norm(abs, platform) === norm(root, platform)) reasons.push(`deletes the whole project folder ${abs}`);
      else if (!isInside(abs, root, platform)) reasons.push(`deletes ${abs}, outside the project ${root}`);
    }
  }
  return reasons;
}

/** Parse a unified diff into added lines with file and line number. */
export function addedLines(diff) {
  const out = [];
  let file = null, line = 0;
  for (const l of (diff || "").split(/\r?\n/)) {
    if (l.startsWith("+++ ")) {
      file = l.slice(4).replace(/^b\//, "");
      continue;
    }
    const h = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
    if (h) {
      line = Number(h[1]);
      continue;
    }
    if (l.startsWith("+") && file) out.push({ file, line: line++, text: l.slice(1) });
    else if (!l.startsWith("-") && !l.startsWith("\\")) line++;
  }
  return out;
}

export function scanAdded(lines, bannedWords = []) {
  const hits = [];
  for (const { file, line, text } of lines) {
    for (const [label, re] of SECRET_PATTERNS) if (re.test(text)) hits.push(`${label} at ${file}:${line}`);
    const low = text.toLowerCase();
    for (const b of bannedWords) if (b && low.includes(b.toLowerCase())) hits.push(`banned word "${b}" at ${file}:${line}`);
  }
  return hits;
}

export function checkCommit(args, rawSeg, repoDir, settings) {
  const reasons = [];
  const all = args.some((a) => a === "-a" || a === "--all" || /^-[a-zA-Z]*a[a-zA-Z]*$/.test(a) && !a.startsWith("--"));
  let diff = git(repoDir, ["diff", "--cached", "-U0", "--no-color", "--no-ext-diff"], 8000) || "";
  let names = (git(repoDir, ["diff", "--cached", "--name-only"]) || "").split(/\r?\n/).filter(Boolean);
  if (all) {
    diff += "\n" + (git(repoDir, ["diff", "-U0", "--no-color", "--no-ext-diff"], 8000) || "");
    names = names.concat((git(repoDir, ["diff", "--name-only"]) || "").split(/\r?\n/).filter(Boolean));
  }
  for (const n of new Set(names)) {
    for (const [re, label] of LOCAL_ONLY_FILE) if (re.test(n.replace(/\\/g, "/"))) reasons.push(`commits ${n} (${label})`);
  }
  const hits = scanAdded(addedLines(diff), listSetting(settings.banned_words));
  if (hits.length) reasons.push(`possible secrets/banned words: ${hits.slice(0, 8).join("; ")}${hits.length > 8 ? ` (+${hits.length - 8} more)` : ""}`);
  if (/co-authored-by:/i.test(rawSeg) && (settings.attribution || "none").toLowerCase() !== "claude")
    reasons.push("commit message has a Co-Authored-By line, but the project's attribution setting is not 'claude'");
  return reasons;
}

export function evaluate(input, env = process.env, platform = process.platform) {
  const cmd = input?.tool_input?.command;
  if (typeof cmd !== "string" || !cmd.trim()) return null;
  const startCwd = input.cwd || process.cwd();
  const { root: foundRoot, setUp } = findProject(startCwd, env.CLAUDE_PROJECT_DIR);
  const root = setUp ? foundRoot : resolve(env.CLAUDE_PROJECT_DIR || startCwd);
  const settings = setUp ? readSettings(foundRoot) : {};
  let cwd = startCwd;
  const reasons = [];

  for (const seg of splitSegments(cmd)) {
    const w = commandWords(seg);
    if (!w.length) continue;
    const name = cmdName(w[0]);
    if (["cd", "set-location", "sl", "chdir", "pushd"].includes(name) && w[1]) {
      const p = resolvePathWord(w.slice(1).filter((x) => !x.startsWith("-"))[0] || "", cwd, platform);
      if (p) cwd = p;
      continue;
    }
    if (name === "git") {
      const { dir, sub, args } = gitArgs(w);
      const repoDir = dir ? resolvePathWord(dir, cwd, platform) || cwd : cwd;
      if (sub === "push") reasons.push(...checkPush(args, repoDir, settings));
      else if (sub === "commit") reasons.push(...checkCommit(args, seg, repoDir, settings));
      else if (sub === "reset" && args.includes("--hard")) reasons.push("git reset --hard discards uncommitted work");
      else if (sub === "clean" && args.some((a) => /^-[a-zA-Z]*f/.test(a) || a === "--force")) reasons.push("git clean -f deletes untracked files");
      continue;
    }
    reasons.push(...checkDelete(w, cwd, root, platform));
  }
  if (!reasons.length) return null;
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "ask",
      permissionDecisionReason: `cube-lanes guard: ${[...new Set(reasons)].join(" | ")}. Approve only if you meant this.`,
    },
  };
}

if (isMain(import.meta.url)) {
  try {
    const out = evaluate(readStdinJson());
    if (out) emit(out);
  } catch {}
  process.exit(0);
}
