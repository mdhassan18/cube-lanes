// SessionStart: add the slim core rules, plus project status (settings, living handoff) to the session.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readStdinJson, readText, emit, exists, isMain } from "./lib/io.mjs";
import { findProject, readSettings, PACKAGE_DIR } from "./lib/project.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT || join(here, "..");

export function buildContext(input, env = process.env) {
  const source = input.source || "startup";
  let core = readText(join(pluginRoot, "CORE.md")) || "";
  core = core.replaceAll("${CLAUDE_PLUGIN_ROOT}", pluginRoot.replace(/\\/g, "/"));

  const { root, setUp } = findProject(input.cwd || process.cwd(), env.CLAUDE_PROJECT_DIR);
  const settings = setUp ? readSettings(root) : {};
  const handoff = join(root, PACKAGE_DIR, "HANDOFF.md");
  const hasHandoff = setUp && exists(handoff);
  const notes = [];

  if (source === "compact") {
    // Context was just compacted: the core is still needed, plus a pointer back to the handoff.
    if (hasHandoff) notes.push(`Context was compacted. If you lost track of state, decisions or next steps, re-read \`${PACKAGE_DIR}/HANDOFF.md\` (and \`${PACKAGE_DIR}/auto/state.md\`) before continuing. Then carry on with the current work; no new start gate.`);
  } else if (source === "resume") {
    // Same conversation continued: nothing new to say beyond the core.
  } else if (hasHandoff) {
    notes.push(
      `This project has a living handoff: \`${handoff.replace(/\\/g, "/")}\`. Before anything else, read it and \`${PACKAGE_DIR}/auto/state.md\` (git state saved automatically). ` +
        `Your FIRST reply: where we were, what was in flight (lanes, background jobs, agents: re-run any that were lost), anything the handoff says is unverified, and the exact next step. ` +
        `Compare the saved git state with the live \`git status\` and say if anything changed since. Then wait for the start gate. Don't start work just because a handoff exists.`
    );
  }

  if (setUp && !settings.start_gate) {
    notes.push("This project has no `start_gate` setting yet: the first time work would start, ask which level (relaxed (Recommended) / strict) and save it in the `## cube-lanes settings` block of the project CLAUDE.md.");
  }
  if (!setUp && source !== "compact" && source !== "resume") {
    notes.push("This folder isn't set up for cube-lanes (no settings, no living handoff). If the user starts substantial work here, offer `/cube-lanes:kickoff` once; don't push it for quick questions.");
  }

  return [core.trim(), ...notes].filter(Boolean).join("\n\n");
}

// Run as a hook (skipped when imported by the tests).
if (isMain(import.meta.url)) {
  try {
    const input = readStdinJson();
    const ctx = buildContext(input);
    if (ctx) emit({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: ctx } });
  } catch {
    // Never block a session.
  }
  process.exit(0);
}
