// Minimal, quote-aware splitting of shell command lines (bash, PowerShell, cmd).
// Used only to recognise machine formats (git sub-commands, flags, paths), never to read intent from prose.

/** Split a command line into segments at ; && || | & and newlines, outside quotes. */
export function splitSegments(cmd) {
  const segs = [];
  let cur = "", q = null;
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (q) {
      cur += ch;
      if (ch === q) q = null;
      else if (ch === "\\" && q === '"' && i + 1 < cmd.length) cur += cmd[++i];
      continue;
    }
    if (ch === "'" || ch === '"') {
      q = ch;
      cur += ch;
      continue;
    }
    if (ch === "\n" || ch === "\r" || ch === ";" || ch === "|" || ch === "&") {
      if (cur.trim()) segs.push(cur.trim());
      cur = "";
      if ((ch === "&" || ch === "|") && cmd[i + 1] === ch) i++;
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) segs.push(cur.trim());
  return segs;
}

/** Split one segment into words, removing quotes. */
export function words(seg) {
  const out = [];
  let cur = "", q = null, any = false;
  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i];
    if (q) {
      if (ch === q) q = null;
      else if (ch === "\\" && q === '"' && /["\\$`]/.test(seg[i + 1] || "")) cur += seg[++i];
      else cur += ch;
      continue;
    }
    if (ch === "'" || ch === '"') {
      q = ch;
      any = true;
      continue;
    }
    if (/\s/.test(ch)) {
      if (cur || any) out.push(cur);
      cur = "";
      any = false;
      continue;
    }
    cur += ch;
  }
  if (cur || any) out.push(cur);
  return out;
}

/** Strip leading env assignments (A=b cmd), `sudo`, `command`, `&`, `.` call operators. */
export function commandWords(seg) {
  const w = words(seg);
  while (w.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]) || ["sudo", "command", "exec", "&", "."].includes(w[0]) || /^\$env:[\w]+$/i.test(w[0]))) {
    if (/^\$env:/i.test(w[0]) && w[1] === "=") w.splice(0, 3);
    else w.shift();
  }
  return w;
}

/** Base name of a command word, lower-case, without .exe and path. */
export function cmdName(word) {
  return (word || "").replace(/^.*[\\/]/, "").replace(/\.(exe|cmd|bat)$/i, "").toLowerCase();
}
