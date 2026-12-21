// Builds the mid-project progress deck (about 10 minutes) and its speaker script.
// Outline: midterm_2026-12_outline.md. Needs pptxgenjs 3.12:
//   npm install pptxgenjs@3.12.0
//   node docs/presentations/build_midterm_deck.js docs/presentations
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const OUT_DIR = process.argv[2] || __dirname;
const DECK = path.join(OUT_DIR, "midterm_2026-12.pptx");
const SCRIPT = path.join(OUT_DIR, "midterm_2026-12_script.md");

// ---------- Palette (same family as the December progress report) ----------
const NAVY = "1F4E79", BLUE = "2E75B6", ORANGE = "C55A11", TEXT = "2D2D2D", MUTED = "6B6B6B";
const TINT = "EEF3F8", LIGHT = "A0BBDD", PALE = "FFF2CC", GREEN = "2E7D32", WHITE = "FFFFFF";
const FONT = "Calibri", MONO = "Consolas";

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 in
pres.title = "Edge FL testbed: federated optimization, mid-project progress";
pres.author = "Syed Muhammad Abubakar";
pres.company = "University of Genoa";
pres.theme = { headFontFace: FONT, bodyFontFace: FONT };

const FOOTER = "S. M. Abubakar  ·  Edge FL testbed: mid-project progress  ·  December 2026";
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: WHITE },
  objects: [
    { rect: { x: 0, y: 0, w: 10, h: 0.08, fill: { color: NAVY } } },
    { text: { text: FOOTER, options: { x: 0.5, y: 5.28, w: 7.5, h: 0.25, fontFace: FONT,
      fontSize: 10, color: MUTED, margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.28, w: 0.5, h: 0.25, fontFace: FONT, fontSize: 10, color: MUTED,
    align: "right" },
});
pres.defineSlideMaster({ title: "DARK", background: { color: NAVY } });

// ---------- Helpers ----------
const notes = [];
function say(s, title, minutes, script) {
  s.addNotes(script);
  notes.push([title, minutes, script]);
}
function content(kicker, title) {
  const s = pres.addSlide({ masterName: "CONTENT" });
  s.addText(kicker.toUpperCase(), { x: 0.5, y: 0.2, w: 9, h: 0.3, fontFace: FONT, fontSize: 12,
    bold: true, color: BLUE, charSpacing: 1, margin: 0 });
  s.addText(title, { x: 0.5, y: 0.5, w: 9, h: 0.85, fontFace: FONT, fontSize: 23, bold: true,
    color: NAVY, valign: "top", margin: 0 });
  return s;
}
function txt(s, text, x, y, w, h, o) {
  s.addText(text, Object.assign({ x, y, w, h, fontFace: FONT, fontSize: 16, color: TEXT,
    valign: "top", margin: 0 }, o));
}
// items: string or [boldLead, rest]
function bullets(s, items, x, y, w, h, o) {
  const runs = [];
  items.forEach((it, i) => {
    const br = i < items.length - 1;
    if (Array.isArray(it)) {
      runs.push({ text: it[0], options: { bold: true, bullet: { indent: 15 }, color: NAVY } });
      runs.push({ text: it[1], options: { breakLine: br } });
    } else {
      runs.push({ text: it, options: { bullet: { indent: 15 }, breakLine: br } });
    }
  });
  s.addText(runs, Object.assign({ x, y, w, h, fontFace: FONT, fontSize: 16, color: TEXT,
    valign: "top", paraSpaceAfter: 8, margin: 0 }, o));
}
function box(s, x, y, w, h, fill, line) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08,
    fill: { color: fill }, line: { color: line || fill, width: 1.25 } });
}
function label(s, text, x, y, w, h, o) {
  s.addText(text, Object.assign({ x, y, w, h, fontFace: FONT, fontSize: 14, color: TEXT,
    align: "center", valign: "middle", margin: 3 }, o));
}
function arrow(s, x, y, w, h, color, o) {
  s.addShape(pres.shapes.LINE, Object.assign({ x, y, w, h,
    line: { color: color || MUTED, width: 2, endArrowType: "triangle" } }, o));
}
function callout(s, text, x, y, w, h) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06,
    fill: { color: PALE }, line: { color: ORANGE, width: 1 } });
  label(s, text, x, y, w, h, { fontSize: 14, bold: true, color: ORANGE });
}
function cite(s, text) {
  txt(s, text, 0.5, 4.98, 9, 0.25, { fontSize: 10, color: MUTED, valign: "middle" });
}
const chartBase = {
  catAxisLabelFontFace: FONT, valAxisLabelFontFace: FONT, dataLabelFontFace: FONT,
  legendFontFace: FONT, valAxisTitleFontFace: FONT, catAxisTitleFontFace: FONT,
  catAxisLabelColor: TEXT, valAxisLabelColor: MUTED, catAxisLabelFontSize: 12,
  valAxisLabelFontSize: 11, legendFontSize: 12, valAxisTitleFontSize: 12,
  catAxisTitleFontSize: 12, valAxisTitleColor: MUTED, catAxisTitleColor: MUTED,
  valGridLine: { color: "E2E8F0", size: 0.5 }, catGridLine: { style: "none" },
};
function table(s, rows, x, y, w, colW, o) {
  const data = rows.map((r, i) => r.map((c) => ({ text: String(c), options: i === 0
    ? { bold: true, color: WHITE, fill: { color: NAVY } }
    : { fill: { color: i % 2 ? WHITE : TINT } } })));
  s.addTable(data, Object.assign({ x, y, w, colW, fontFace: FONT, fontSize: 12, color: TEXT,
    border: { type: "solid", pt: 0.5, color: "D0D7E2" }, valign: "middle", margin: 0.05 }, o));
}

let s;

// ===== 1. Title =====
s = pres.addSlide({ masterName: "DARK" });
txt(s, "MID-PROJECT PROGRESS  ·  PROJECT WORK (6 CFU)", 0.7, 0.9, 8.6, 0.35,
  { fontSize: 13, bold: true, color: LIGHT, charSpacing: 1 });
txt(s, "Federated optimization on a real edge testbed", 0.7, 1.3, 8.6, 1.4,
  { fontSize: 34, bold: true, color: WHITE, valign: "bottom" });
txt(s, "From a server-based federated setup to decentralized, fault-tolerant federated learning",
  0.7, 2.8, 8.6, 0.6, { fontSize: 18, color: LIGHT });
txt(s, [
  { text: "Syed Muhammad Abubakar", options: { bold: true, color: WHITE, breakLine: true } },
  { text: "Supervisor: Prof. Giulio Ferro  ·  University of Genoa  ·  December 2026",
    options: { color: LIGHT } },
], 0.7, 3.9, 8.6, 0.8, { fontSize: 15 });
say(s, "Title", "0:15",
  "Good morning. I'm Abubakar, and this is the mid-project progress report for my project work " +
  "with Professor Ferro: a federated learning testbed on real edge boards. In about ten minutes I'll " +
  "show what I have built and measured so far, and the plan for the rest of the project.");

// ===== 2. Goal =====
s = content("Goal", "Measure how federated optimization behaves on real, heterogeneous edge boards");
box(s, 0.5, 1.45, 9, 1.05, TINT, LIGHT);
txt(s, [
  { text: "Research question  ", options: { bold: true, color: BLUE } },
  { text: "How does decentralized federated optimization behave on real edge boards when nodes " +
    "crash, links degrade, some nodes are slow or the topology changes, compared with the classic " +
    "server-based setup?", options: { color: NAVY } },
], 0.7, 1.55, 8.6, 0.9, { fontSize: 16, valign: "middle" });
txt(s, "Federated means", 0.5, 2.75, 4.3, 0.35, { fontSize: 16, bold: true, color: NAVY });
bullets(s, [
  "Each board keeps its own data private",
  "Boards only exchange model vectors",
  "Together they solve one shared problem",
], 0.5, 3.15, 4.3, 1.7);
txt(s, "What real hardware adds", 5.2, 2.75, 4.3, 0.35, { fontSize: 16, bold: true, color: ORANGE });
bullets(s, [
  "ARM boards 3–4× slower than the x86 board",
  "Every message costs milliseconds",
  "Nodes and links can fail; a server can stop everything",
], 5.2, 3.15, 4.3, 1.7);
say(s, "Goal", "0:45",
  "The project is about federated learning, or more precisely federated optimization. Federated " +
  "means that each board keeps its own data private; the boards only exchange model vectors, and " +
  "together they solve one shared problem.\n\n" +
  "The question is: how does this behave on real hardware when things go wrong, when nodes crash, " +
  "links get worse or some nodes are slow? And how does the decentralized version, with no server, " +
  "compare with the classic server-based one? Most federated learning results come from simulations " +
  "in one process. On the right is what real boards add, and none of it shows up in a simulation.");

// ===== 3. Three setups =====
s = content("Key idea", "Three ways to solve the same problem; the project moves from left to right");
const cols = [
  ["Centralized", "One machine holds all the data and solves directly", "Reference x* (step 2.0)", MUTED],
  ["Federated, server-based (star)", "Data stays on each node; a coordinator only combines their vectors, like an FL server", "Done: steps 2.1–2.2", BLUE],
  ["Federated, decentralized (graph)", "No server; each node talks only to its neighbours", "Next: 2.3–2.4, then Phase 3", ORANGE],
];
cols.forEach(([h, d, tag, c], i) => {
  const x = 0.5 + i * 3.05, cx = x + 1.425, cy = 2.25;
  box(s, x, 1.45, 2.85, 3.1, i === 0 ? "F5F5F5" : TINT, i === 0 ? "DDDDDD" : TINT);
  const node = (nx, ny, f, r) => s.addShape(pres.shapes.OVAL, { x: nx - r, y: ny - r, w: 2 * r, h: 2 * r,
    fill: { color: f }, line: { color: WHITE, width: 1 } });
  const ln = (x1, y1, x2, y2) => s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2),
    w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), flipH: (x2 - x1) * (y2 - y1) < 0,
    line: { color: c, width: 1.5 } });
  if (i === 0) {
    box(s, cx - 0.55, cy - 0.4, 1.1, 0.8, MUTED);
    label(s, "all data", cx - 0.55, cy - 0.4, 1.1, 0.8, { fontSize: 11, color: WHITE, bold: true });
  } else if (i === 1) {
    const pts = [[cx - 0.75, cy + 0.45], [cx, cy + 0.55], [cx + 0.75, cy + 0.45]];
    pts.forEach(([px, py]) => ln(cx, cy - 0.35, px, py));
    pts.forEach(([px, py]) => node(px, py, BLUE, 0.15));
    node(cx, cy - 0.35, NAVY, 0.22);
  } else {
    const pts = [[cx - 0.7, cy - 0.3], [cx + 0.7, cy - 0.3], [cx + 0.7, cy + 0.45], [cx - 0.7, cy + 0.45]];
    pts.forEach((p, k) => { const q = pts[(k + 1) % 4]; ln(p[0], p[1], q[0], q[1]); });
    pts.forEach(([px, py]) => node(px, py, ORANGE, 0.15));
  }
  txt(s, h, x + 0.15, 3.05, 2.55, 0.55, { fontSize: 14, bold: true, color: NAVY, align: "center" });
  txt(s, d, x + 0.15, 3.55, 2.55, 0.65, { fontSize: 11, align: "center" });
  label(s, tag, x + 0.15, 4.18, 2.55, 0.3, { fontSize: 12, bold: true, color: c });
});
callout(s, "The coordinator is not centralized optimization: it never sees the data, only 16 KB vectors",
  0.5, 4.65, 9, 0.42);
say(s, "Three setups", "0:50",
  "This slide is the key idea of the project. There are three ways to solve the same problem.\n\n" +
  "On the left is centralized optimization: one machine holds all the data and solves the problem " +
  "directly. I use it only as the reference, to know the exact answer.\n\n" +
  "In the middle is server-based federated optimization, the star. The data stays on each node; a " +
  "coordinator only receives a small vector from each node and combines them, just like the server " +
  "in classic federated learning. So when I say coordinator, it is not centralized optimization: it " +
  "never sees the data. This version is done and runs on the boards.\n\n" +
  "On the right is decentralized federated optimization: no server at all, each node talks only to " +
  "its neighbours. That is where the project goes next, because it has no single point of failure.");

// ===== 4. Where I am =====
s = content("Roadmap", "Where I am: Phases 0 and 1 and steps 2.0–2.2 are done; 2.3 is next");
const phases = [
  ["0", "Setup", "Repo, boards, network", "done"],
  ["1", "Communication", "gRPC cost between boards", "done"],
  ["2", "Federated optimization", "2.0–2.2 done (star) · 2.3–2.4 next (graph)", "now"],
  ["3", "Resilience", "Fault injection on the boards", "todo"],
  ["4", "Constrained problem", "Problem from Prof. Ferro", "todo"],
  ["5", "Write-up", "Report, before 15 Feb", "todo"],
];
const pw = 1.45, pg = 0.06;
s.addShape(pres.shapes.LINE, { x: 0.6, y: 2.05, w: 8.8, h: 0, line: { color: LIGHT, width: 3 } });
phases.forEach(([n, name, sub, st], i) => {
  const x = 0.5 + i * (pw + pg);
  const fill = st === "done" ? NAVY : st === "now" ? ORANGE : WHITE;
  const lc = st === "todo" ? LIGHT : fill;
  s.addShape(pres.shapes.OVAL, { x: x + pw / 2 - 0.3, y: 1.75, w: 0.6, h: 0.6,
    fill: { color: fill }, line: { color: lc, width: 2 } });
  label(s, n, x + pw / 2 - 0.3, 1.75, 0.6, 0.6,
    { fontSize: 18, bold: true, color: st === "todo" ? NAVY : WHITE, margin: 0 });
  label(s, name, x, 2.5, pw, 0.55, { fontSize: 14, bold: true, color: NAVY });
  label(s, sub, x, 3.05, pw, 0.7, { fontSize: 12, color: MUTED, valign: "top" });
  const tag = st === "done" ? "✓ Done" : st === "now" ? "In progress" : "Planned";
  label(s, tag, x, 3.75, pw, 0.3, { fontSize: 12, bold: true,
    color: st === "done" ? GREEN : st === "now" ? ORANGE : MUTED });
});
callout(s, "Direction set with Prof. Ferro on 11 Dec: decentralized federated optimization, resilience, " +
  "engineering problems instead of deep-learning FL", 0.5, 4.3, 9, 0.55);
say(s, "Where I am", "0:30",
  "Here is the whole project on one line. Setup and communication are done. In phase two, federated " +
  "optimization, the server-based version is done, including the first run on real boards; the next " +
  "two steps move it to decentralized graphs. Phase three, the resilience experiments, is the main " +
  "contribution, then a constrained problem and the write-up by mid-February.\n\n" +
  "At our meeting on the eleventh of December we agreed to focus on decentralized federated " +
  "optimization and resilience, with engineering problems instead of deep-learning models.");

// ===== 5. Testbed =====
s = content("Phase 0 · Testbed", "The testbed: one x86 server board and ARM client boards on a private gigabit subnet");
box(s, 0.5, 1.6, 1.5, 0.75, "F3F3F3", "CCCCCC");
label(s, "Lab network\n(internet)", 0.5, 1.6, 1.5, 0.75, { fontSize: 12, color: MUTED });
s.addShape(pres.shapes.LINE, { x: 2.0, y: 1.97, w: 0.55, h: 0, line: { color: MUTED, width: 1.5 } });
box(s, 2.55, 1.45, 2.3, 1.05, NAVY);
label(s, [
  { text: "ODROID-H3+", options: { bold: true, breakLine: true } },
  { text: "x86_64 · 4 cores · 8 GB\nCoordinator, NAT, time server", options: { fontSize: 11 } },
], 2.55, 1.45, 2.3, 1.05, { color: WHITE });
s.addShape(pres.shapes.LINE, { x: 3.7, y: 2.5, w: 0, h: 0.45, line: { color: MUTED, width: 2 } });
box(s, 2.55, 2.95, 2.3, 0.55, TINT, LIGHT);
label(s, "Gigabit switch · 192.168.50.0/24", 2.55, 2.95, 2.3, 0.55, { fontSize: 11, color: NAVY, bold: true });
s.addShape(pres.shapes.LINE, { x: 3.7, y: 3.5, w: 0, h: 0.3, line: { color: MUTED, width: 2 } });
s.addShape(pres.shapes.LINE, { x: 1.15, y: 3.8, w: 5.1, h: 0, line: { color: MUTED, width: 2 } });
[[0.4, "Laptop", "controls runs only\n(100 Mbit/s port)", "F3F3F3", MUTED],
 [2.6, "ODROID-N2L #1", "arm64 · client\nUSB 2.0 Ethernet ≈ 300 Mbit/s", BLUE, WHITE],
 [4.8, "More N2Ls", "set up with Ansible", WHITE, BLUE]].forEach(([x, t, sub, f, c]) => {
  s.addShape(pres.shapes.LINE, { x: x + 0.75, y: 3.8, w: 0, h: 0.2, line: { color: MUTED, width: 2 } });
  box(s, x, 4.0, 1.5 + (x > 2 ? 0.2 : 0), 0.85, f, f === WHITE ? BLUE : f);
  label(s, [{ text: t, options: { bold: true, breakLine: true } },
    { text: sub, options: { fontSize: 10 } }], x, 4.0, 1.5 + (x > 2 ? 0.2 : 0), 0.85,
  { fontSize: 12, color: c });
});
txt(s, "Measured baseline", 6.9, 1.45, 2.6, 0.3, { fontSize: 14, bold: true, color: NAVY });
bullets(s, [
  ["0.48 ms ", "round trip H3+ ↔ N2L, 0 % loss"],
  ["335 / 294 Mbit/s ", "H3+ → N2L / N2L → H3+"],
  ["Tests pass ", "on x86_64 and arm64"],
], 6.9, 1.8, 2.6, 1.7, { fontSize: 13 });
box(s, 6.9, 3.6, 2.6, 1.25, PALE, ORANGE);
txt(s, [
  { text: "Ansible ", options: { bold: true, color: ORANGE } },
  { text: "runs the same setup steps on every board over SSH, from one command on one machine " +
    "(nothing to install on the boards).", options: {} },
], 7.0, 3.68, 2.4, 1.1, { fontSize: 12 });
say(s, "Testbed", "0:40",
  "This is the testbed. The ODROID-H3+, an x86 board with four cores, plays the role of the server, " +
  "or coordinator, in the server-based setup. It also shares internet with the other boards and is " +
  "their time server; I'll come back to time on the next slide.\n\n" +
  "The clients are ODROID-N2Ls, ARM boards, connected through USB 2.0 Ethernet adapters, which limits " +
  "them to about 300 megabits per second. Everything sits on its own subnet behind one gigabit switch. " +
  "The laptop only controls the runs.\n\n" +
  "To bring up more boards I use Ansible: a tool that runs the same setup steps on every board over " +
  "SSH from a single command, with nothing to install on the boards.");

// ===== 6. Time =====
s = content("Phase 0 · Time", "Keeping time: chrony syncs the clocks, and every duration is timed on one board");
txt(s, "1 · The problem", 0.5, 1.45, 4.3, 0.35, { fontSize: 15, bold: true, color: NAVY });
bullets(s, [
  "The N2Ls have no clock battery: after every power-off the date is wrong",
  "Then HTTPS fails (“certificate not yet valid”) and apt stops working",
], 0.5, 1.82, 4.3, 1.0, { fontSize: 13, paraSpaceAfter: 4 });
txt(s, "2 · The fix: chrony (an NTP time server and client)", 0.5, 2.8, 4.3, 0.35, { fontSize: 15, bold: true, color: NAVY });
box(s, 0.5, 3.2, 4.3, 1.65, "F7F9FC", "D0D7E2");
s.addText([
  { text: "# H3+ serves time to the subnet", options: { color: MUTED, breakLine: true } },
  { text: "allow 192.168.50.0/24", options: { breakLine: true } },
  { text: "local stratum 10   # keep serving offline", options: { breakLine: true } },
  { text: "# each N2L follows the H3+", options: { color: MUTED, breakLine: true } },
  { text: "server 192.168.50.1 iburst", options: { breakLine: true } },
  { text: "makestep 1 -1      # jump the clock if > 1 s off", options: {} },
], { x: 0.62, y: 3.28, w: 4.1, h: 1.5, fontFace: MONO, fontSize: 9.5, color: TEXT, valign: "top", margin: 0,
  lineSpacingMultiple: 1.1 });
txt(s, "3 · Measuring durations", 5.2, 1.45, 4.3, 0.35, { fontSize: 15, bold: true, color: NAVY });
bullets(s, [
  ["Clocks agree to 0.1–1 ms, ", "the same size as a round trip (0.48 ms), so this is not enough to compare timestamps between boards"],
  ["Rule: ", "every duration starts and stops on the same board; a round trip is timed on the client"],
  ["Python’s time.perf_counter_ns(): ", "high-resolution, monotonic timer that chrony’s corrections cannot move"],
], 5.2, 1.82, 4.3, 2.4, { fontSize: 13, paraSpaceAfter: 6 });
callout(s, "Checked with chronyc sources / chronyc tracking; Ansible sets it up on every board",
  5.2, 4.25, 4.3, 0.6);
cite(s, "Config: /etc/chrony/chrony.conf on each board · setup steps in docs/setup.md");
say(s, "Time", "0:50",
  "Time needed more care than I expected, and there are two separate problems.\n\n" +
  "The first is the wall clock. The N2Ls have no clock battery, so after every power-off their date " +
  "is wrong. Then HTTPS fails with “certificate not yet valid”, and even installing packages stops " +
  "working. I fixed this with chrony, which is a standard Linux implementation of NTP, the network " +
  "time protocol. The H3+ runs a chrony server for the testbed subnet, with “local stratum 10” so it " +
  "keeps serving even if the lab internet is down. Each N2L is a chrony client of the H3+, and " +
  "“makestep” lets it jump straight to the right time after boot instead of drifting slowly. I check " +
  "it with chronyc sources and chronyc tracking, and Ansible now sets it up on every board.\n\n" +
  "The second problem is measurement. Even synced, the clocks only agree to between 0.1 and 1 " +
  "millisecond, which is as large as a round trip. So I never subtract timestamps from two boards. " +
  "Every duration starts and stops on the same board, timed with Python's perf_counter, a " +
  "high-resolution monotonic timer that chrony's corrections cannot move.");

// ===== 7. Repository structure =====
s = content("Engineering", "The repository is organised so every run is reproducible and traceable");
box(s, 0.5, 1.45, 4.55, 3.45, "F7F9FC", "D0D7E2");
const tree = [
  ["edge-fl-testbed/", ""],
  ["├─ src/edge_fl/", "library code"],
  ["│  ├─ comms/", "Phase 1: gRPC echo"],
  ["│  ├─ distopt/", "Phase 2: ADMM, star"],
  ["│  └─ fl/  metrics/  common/", ""],
  ["├─ experiments/", "one folder per phase"],
  ["│  ├─ 01_communication/", ""],
  ["│  └─ 02_distributed_optimization/", ""],
  ["├─ results/", "time_host_kind/"],
  ["├─ configs/", "YAML configs"],
  ["├─ deploy/", "docker/  ansible/"],
  ["├─ tests/", "pytest, runs in CI"],
  ["└─ docs/", "plan, log, tracker"],
];
tree.forEach(([a, b], i) => {
  const y = 1.58 + i * 0.235;
  const o = { y, h: 0.235, fontFace: MONO, fontSize: 9, valign: "middle", margin: 0 };
  s.addText(a, Object.assign({ x: 0.62, w: 2.65, color: i === 0 ? NAVY : TEXT, bold: i === 0 }, o));
  if (b) s.addText(b, Object.assign({ x: 3.3, w: 1.72, color: BLUE }, o));
});
const principles = [
  ["Code apart from experiments", "Reusable code in src/; each phase's scripts, config and README in experiments/"],
  ["Nothing hardcoded", "Boards, addresses and parameters come from YAML configs"],
  ["Every run is traceable", "Own folder named time_host_kind with meta.json: settings, versions, machine"],
  ["Same code everywhere", "Locked deps (uv), multi-arch Docker, Ansible, CI on every push"],
  ["Living documentation", "plan.md, a dated log, a phase README and a tracker sheet"],
];
principles.forEach(([h, d], i) => {
  const y = 1.45 + i * 0.7;
  s.addShape(pres.shapes.RECTANGLE, { x: 5.3, y: y + 0.05, w: 0.07, h: 0.55, fill: { color: BLUE },
    line: { color: BLUE } });
  txt(s, [{ text: h, options: { bold: true, color: NAVY, breakLine: true } },
    { text: d, options: { fontSize: 12, color: TEXT } }], 5.5, y, 4.0, 0.68, { fontSize: 14 });
});
say(s, "Repository structure", "0:55",
  "A word on how the project is organised, because much of the reliability of the results comes " +
  "from this.\n\n" +
  "On the left is the repository. The library code lives in src, one package per layer: comms for " +
  "the gRPC layer, distopt for the optimization, and packages for federated learning, metrics and " +
  "shared utilities. The experiments folder has one folder per phase, each with its scripts, config " +
  "and a README that is the living document for that phase.\n\n" +
  "On the right are the principles. Code is kept apart from experiments. Nothing about the hardware " +
  "is hardcoded. Every run writes its own folder, named after the time, the machine and the kind of " +
  "run, with a meta file of settings and versions, so every number in this talk traces back to a run. " +
  "Dependencies are locked, the same code runs on x86 and ARM, and the tests run on every push.");

// ===== 8. Why gRPC =====
s = content("Phase 1 · Communication layer", "Why gRPC: direct, typed calls between boards, with no broker in the middle");
txt(s, "What gRPC is", 0.5, 1.45, 3.6, 0.35, { fontSize: 15, bold: true, color: NAVY });
bullets(s, [
  "A remote procedure call framework: one board calls a function on another as if it were local",
  "Messages are defined once in a .proto file; code is generated for Python on x86 and ARM",
  "Binary Protocol Buffers over HTTP/2 on TCP",
], 0.5, 1.85, 3.6, 2.9, { fontSize: 13, paraSpaceAfter: 6 });
table(s, [
  ["", "gRPC", "MQTT"],
  ["Pattern", "Request–reply, board to board", "Publish–subscribe via a broker"],
  ["Middleman", "None", "Broker: extra hop, single point of failure"],
  ["Message types", "Typed contract (.proto)", "Raw bytes; format is up to you"],
  ["Large messages", "Tested up to 50 MB", "Built for small sensor messages"],
  ["Peer-to-peer", "Every board can be a server", "All traffic goes through the broker"],
], 4.35, 1.5, 5.15, [1.25, 1.85, 2.05], { fontSize: 11 });
callout(s, "A broker would be a hidden coordinator: the single point of failure Phase 3 sets out to remove",
  0.5, 4.3, 9, 0.5);
cite(s, "MQTT stays a good fit for light, one-way sensor telemetry · Flower, a common FL framework, also uses gRPC");
say(s, "Why gRPC", "0:50",
  "Before the measurements, why gRPC?\n\n" +
  "gRPC is a remote procedure call framework from Google: one board calls a function on another board " +
  "as if it were local. The messages are defined once in a .proto file, and the code is generated for " +
  "Python on both x86 and ARM, so both sides always agree on the format. Messages travel as compact " +
  "binary Protocol Buffers over HTTP/2.\n\n" +
  "The obvious alternative for IoT is MQTT. MQTT is publish–subscribe: every message goes through a " +
  "broker. That is great for light, one-way sensor data. But for this project, the broker is an extra " +
  "hop on every message and, more importantly, a hidden coordinator. If it fails, everything stops, " +
  "and removing that single point of failure is exactly what phase three is about. gRPC instead lets " +
  "every board be a server and call its neighbours directly, handles typed messages and large payloads, " +
  "and is what the Flower federated learning framework uses as well.");

// ===== 9. Phase 1 results =====
s = content("Phase 1 · Communication", "gRPC reaches 86–89 % of the raw link; a small message costs a fixed ~1.7 ms");
s.addChart(pres.charts.BAR, [
  { name: "Raw TCP (iperf3)", labels: ["H3+ → N2L", "N2L → H3+"], values: [335, 294] },
  { name: "gRPC, 50 MB message", labels: ["H3+ → N2L", "N2L → H3+"], values: [287, 261] },
], Object.assign({}, chartBase, {
  x: 0.4, y: 1.45, w: 5.0, h: 3.45, barDir: "col", barGapWidthPct: 60,
  chartColors: ["BFBFBF", BLUE], showLegend: true, legendPos: "b",
  showValue: true, dataLabelFontSize: 12, dataLabelColor: TEXT, dataLabelPosition: "outEnd",
  valAxisMinVal: 0, valAxisMaxVal: 400, valAxisMajorUnit: 100,
  showValAxisTitle: true, valAxisTitle: "Mbit/s",
}));
txt(s, "Echo, upload and download, 1 KB to 50 MB, timed on the client", 5.7, 1.45, 3.8, 0.55,
  { fontSize: 12, color: MUTED, italic: true });
bullets(s, [
  ["Big messages: ", "gRPC adds little; the USB 2.0 adapter is the limit"],
  ["Small messages: ", "1.7 ms when the H3+ serves, 3.7 ms when an N2L serves: CPU-bound"],
  ["Model: ", "time ≈ 1.7 ms + size ÷ bandwidth, within 4 % over the whole range"],
], 5.7, 2.05, 3.8, 2.1, { fontSize: 14 });
callout(s, "Model vectors are 16 KB → the fixed cost dominates, so the number of rounds sets the run time",
  5.7, 4.15, 3.8, 0.75);
say(s, "Phase 1: results", "0:45",
  "Phase one measured what a gRPC message costs between the H3+ and the N2L, from one kilobyte to " +
  "fifty megabytes. For big messages, gRPC gets 86 to 89 percent of the raw link measured with " +
  "iperf3, so the software adds little; the USB adapter is the limit.\n\n" +
  "Small messages cost a fixed 1.7 milliseconds when the H3+ is the server, and 3.7 when an N2L is, " +
  "so the CPU, not the network, sets that cost. A simple model, fixed cost plus size over bandwidth, " +
  "fits every measurement within four percent.\n\n" +
  "The consequence: the model vectors we exchange are only 16 kilobytes, so the fixed cost dominates " +
  "and the number of rounds decides how long a run takes.");

// ===== 10. Phase 2 method =====
s = content("Phase 2 · Method", "Server-based federated ADMM on a ridge problem whose exact optimum is known");
txt(s, "Validation problem (from Prof. Ferro)", 0.5, 1.45, 4.4, 0.35, { fontSize: 15, bold: true, color: NAVY });
box(s, 0.5, 1.85, 4.4, 0.6, TINT, LIGHT);
label(s, "min  ½‖Ax − b‖² + ½ xᵀ diag(λ) x", 0.5, 1.85, 4.4, 0.6,
  { fontFace: "Cambria Math", fontSize: 17, color: NAVY });
bullets(s, [
  ["Data: ", "colon-cancer gene expression, 62 patients × 2000 genes"],
  ["Exact optimum x* ", "from a closed form; every run is scored by its distance to it"],
  ["Rows split over N clients; ", "raw data never leaves a client"],
], 0.5, 2.6, 3.9, 2.3, { fontSize: 13 });
box(s, 6.15, 1.5, 2.1, 0.75, NAVY);
label(s, [{ text: "Coordinator (≈ FL server)", options: { bold: true, breakLine: true } },
  { text: "combines wᵢ in fixed order → z", options: { fontSize: 10 } }],
6.15, 1.5, 2.1, 0.75, { color: WHITE, fontSize: 12 });
[5.15, 6.7, 8.25].forEach((x, i) => {
  box(s, x - 0.6, 3.6, 1.2, 0.7, BLUE);
  label(s, [{ text: `Client ${i + 1}`, options: { bold: true, breakLine: true } },
    { text: "private rows Aᵢ, bᵢ", options: { fontSize: 10 } }], x - 0.6, 3.6, 1.2, 0.7,
  { color: WHITE, fontSize: 13 });
  const cx = 7.2;
  s.addShape(pres.shapes.LINE, { x: Math.min(cx, x) - 0.08, y: 2.3, w: Math.abs(cx - x), h: 1.25,
    flipH: x < cx, line: { color: ORANGE, width: 1.75, endArrowType: "triangle" } });
});
label(s, "z ↓  wᵢ ↑\n16 KB each,\nevery round", 4.7, 1.45, 1.35, 0.8,
  { fontSize: 11, color: ORANGE, bold: true, align: "right" });
txt(s, "Woodbury: each client solves an mᵢ × mᵢ system (10–31 rows) instead of 2000 × 2000: ≈ 40× faster",
  5.0, 4.4, 4.5, 0.5, { fontSize: 12, color: MUTED });
cite(s, "Alon et al., PNAS 1999 (data) · Boyd et al., Found. Trends ML 2011 (consensus ADMM)");
say(s, "Phase 2: method", "0:45",
  "Phase two needs a problem with a known exact answer. Professor Ferro gave me a weighted ridge " +
  "regression on gene-expression data: 62 patients, 2000 genes. It has exactly one minimizer, which I " +
  "compute directly, and every federated run is scored by its distance to it.\n\n" +
  "The rows are split across N clients, and each client keeps its rows private. The algorithm is " +
  "consensus ADMM in its server-based form. Each round the coordinator sends the shared vector z to " +
  "every client; each client solves a small local problem on its own data and sends back one vector; " +
  "the coordinator combines them in a fixed order into the new z. That is the same pattern as a " +
  "federated learning server and its clients, and each message is 16 kilobytes.");

// ===== 11. Phase 2 simulation =====
s = content("Phase 2 · Simulation (steps 2.0–2.1)", "Exact optimum to 10⁻¹², and ρ must be tuned per number of clients");
const rhos = ["0.3", "0.8", "1.5", "3", "6", "10", "30"];
s.addChart(pres.charts.LINE, [
  { name: "N = 1", labels: rhos, values: [95, 39, 36, 62, 116, 187, 544] },
  { name: "N = 2", labels: rhos, values: [null, 1157, 591, 196, 289, 389, 1080] },
  { name: "N = 3", labels: rhos, values: [null, 1285, 640, 276, 427, 625, 1616] },
  { name: "N = 6", labels: rhos, values: [null, 1168, 493, 501, 805, 1138, null] },
], Object.assign({}, chartBase, {
  x: 0.4, y: 1.4, w: 5.3, h: 3.55, chartColors: ["9E9E9E", BLUE, NAVY, ORANGE],
  lineSize: 2, lineDataSymbol: "circle", lineDataSymbolSize: 6, showLegend: true, legendPos: "b",
  valAxisLogScaleBase: 10, valAxisMinVal: 10, valAxisMaxVal: 3000, displayBlanksAs: "gap",
  showValAxisTitle: true, valAxisTitle: "Rounds to 10⁻⁸ (log)",
  showCatAxisTitle: true, catAxisTitle: "Penalty ρ",
}));
bullets(s, [
  ["Correct: ", "N = 1 is bit-identical to the centralized reference; N = 2–6 reach x* to ≈ 2 × 10⁻¹²"],
  ["Portable: ", "same rounds on laptop, H3+ and N2L"],
  ["ρ = 0.8 ", "(original script) needs ≈ 1200 rounds for N ≥ 2; ρ ≈ 3 needs 200–500"],
], 6.0, 1.45, 3.5, 3.4, { fontSize: 14 });
say(s, "Phase 2: simulation", "0:45",
  "Before going on hardware I checked correctness in simulation. With one client, the federated code " +
  "gives exactly the same numbers as the centralized reference, bit for bit. With two to six clients it " +
  "reaches the exact optimum to about ten to the minus twelve, with the same number of rounds on the " +
  "laptop, the H3+ and the N2L.\n\n" +
  "The chart shows the penalty rho against the rounds needed, on a log scale. The 0.8 from the original " +
  "script is fine for one client, but with two or more it needs about twelve hundred rounds, while rho " +
  "around three needs two to five hundred. Since rounds set the run time, this matters a lot.");

// ===== 12. Step 2.2 on the boards =====
const L22 = ["N2L, N = 1\n1.66 + 4.63 ms", "N2L, N = 2\n1.05 + 2.98 ms", "H3+ client, N = 2\n0.20 + 3.94 ms"];
s = content("Phase 2 · Step 2.2 on the boards (11 Dec)", "Real multi-board run matches the simulator to 2.5 × 10⁻¹², and the N2L is the straggler");
s.addChart(pres.charts.BAR, [
  { name: "Compute", labels: L22, values: [1.66, 1.05, 0.20] },
  { name: "Exchange + waiting", labels: L22, values: [4.63, 2.98, 3.94] },
], Object.assign({}, chartBase, {
  x: 0.4, y: 1.45, w: 5.0, h: 3.45, barDir: "bar", barGrouping: "stacked", barGapWidthPct: 50,
  chartColors: [NAVY, "BFBFBF"], showLegend: true, legendPos: "b", catAxisLabelFontSize: 11,
  valAxisMinVal: 0, valAxisMaxVal: 7, valAxisMajorUnit: 1,
  showValAxisTitle: true, valAxisTitle: "ms per round (median, each board’s own clock)",
}));
txt(s, "Coordinator on the H3+, ρ = 3, 300 rounds", 5.7, 1.45, 3.8, 0.3,
  { fontSize: 12, color: MUTED, italic: true });
bullets(s, [
  ["Correct on hardware: ", "within 2.5 × 10⁻¹² of the simulator, same round to 10⁻⁸ (62 and 196)"],
  ["Straggler measured: ", "the N2L arrives last in 298 of 300 rounds"],
  ["Barrier cost: ", "the H3+ client computes for 0.2 ms, then waits ≈ 3.9 ms for the N2L"],
], 5.7, 1.85, 3.8, 2.3, { fontSize: 14 });
callout(s, "Each round runs at the pace of the slowest client", 5.7, 4.2, 3.8, 0.6);
say(s, "Step 2.2 on the boards", "0:50",
  "This is new since our last meeting: the server-based federated ADMM now runs over gRPC on the real " +
  "boards, with the coordinator on the H3+, first with one client on the N2L, then with two clients.\n\n" +
  "It is correct: every program is within 2.5 times ten to the minus twelve of the simulator and " +
  "converges in exactly the same round. Not bit-identical, as expected, because x86 and ARM round " +
  "slightly differently.\n\n" +
  "The chart splits each client's round into computing and exchanging plus waiting, each measured on " +
  "its own board's clock. Computing is small everywhere. The H3+ client computes in 0.2 milliseconds " +
  "and then waits almost four for the N2L, which arrives last in 298 of 300 rounds. That is the cost of " +
  "the server's synchronous barrier, measured on real hardware.");

// ===== 13. Next =====
s = content("What comes next", "Next: decentralized federated optimization, then fault injection on the boards");
const steps = [
  ["Late Dec", "2.3 Decentralized simulator", "Decentralized ADMM vs gradient tracking on ring, grid, complete and random graphs"],
  ["Late Dec – Jan", "2.4 Peer-to-peer node", "Every board is gRPC client and server; neighbours from a topology file"],
  ["January", "3 Resilience experiments", "Crash and rejoin, link cut, delay / loss (tc netem), stragglers, topology change"],
  ["Jan – Feb", "4 Constrained problem", "Prof. Ferro's problem on the same machinery"],
  ["1–15 Feb", "5 Write-up", "Report, results, handover"],
];
steps.forEach(([when, what, d], i) => {
  const y = 1.45 + i * 0.58;
  box(s, 0.5, y, 1.35, 0.48, i < 2 ? ORANGE : NAVY);
  label(s, when, 0.5, y, 1.35, 0.48, { fontSize: 11, bold: true, color: WHITE });
  txt(s, [{ text: what + "   ", options: { bold: true, color: NAVY } },
    { text: d, options: { fontSize: 12, color: TEXT } }], 2.0, y, 4.3, 0.5, { fontSize: 13, valign: "middle" });
});
box(s, 6.55, 1.45, 2.95, 2.85, TINT, LIGHT);
txt(s, "Phase 3 design", 6.7, 1.55, 2.7, 0.3, { fontSize: 14, bold: true, color: NAVY });
txt(s, [
  { text: "5 faults × 4 topologies", options: { bold: true, breakLine: true } },
  { text: "star · ring · grid · complete", options: { color: MUTED, breakLine: true } },
  { text: " ", options: { breakLine: true } },
  { text: "Measured each time:", options: { bold: true, breakLine: true } },
  { text: "Does it still converge?", options: { bullet: { indent: 12 }, breakLine: true } },
  { text: "How close to x*?", options: { bullet: { indent: 12 }, breakLine: true } },
  { text: "How fast does it recover?", options: { bullet: { indent: 12 } } },
], 6.7, 1.9, 2.7, 2.3, { fontSize: 13 });
callout(s, "Hypothesis: the star stops when its coordinator fails; decentralized graphs slow down but keep going",
  0.5, 4.4, 9, 0.5);
cite(s, "Shi et al., IEEE TSP 2014 (decentralized ADMM) · Nedić, Olshevsky, Shi, SIAM J. Optim. 2017 (gradient tracking)");
say(s, "What comes next", "0:55",
  "Here is the plan to February.\n\n" +
  "Next is step 2.3: a simulator for decentralized federated optimization, with no coordinator. I'll " +
  "implement decentralized ADMM and compare it with gradient tracking on rings, grids, complete and " +
  "random graphs. Step 2.4 makes it real: every board becomes both gRPC client and server and talks " +
  "only to its neighbours.\n\n" +
  "January is for phase three, the resilience experiments: crash a node, cut a link, add delay or loss " +
  "with Linux netem, use the slow N2Ls as stragglers, and change the topology mid-run, each on four " +
  "topologies. Each time I measure whether it still converges, how close it gets, and how fast it " +
  "recovers. My hypothesis: the star stops when its coordinator fails, while the graphs slow down but " +
  "keep going. Then the constrained problem, and the write-up in February.");

// ===== 14. Summary & questions =====
s = content("Summary", "Summary and the proposed path forward");
txt(s, "So far", 0.5, 1.45, 4.4, 0.35, { fontSize: 16, bold: true, color: NAVY });
bullets(s, [
  ["Testbed works: ", "gRPC at 86–89 % of the link, ≈ 1.7 ms per small message"],
  ["Federated ADMM validated: ", "exact optimum to 10⁻¹², identical on x86 and ARM"],
  ["On real boards: ", "matches simulation; the slowest client sets every round"],
  ["Lesson: ", "rounds and stragglers, not compute, set the cost"],
], 0.5, 1.85, 4.4, 2.3, { fontSize: 14 });
txt(s, "Proposed path forward", 5.2, 1.45, 4.3, 0.35, { fontSize: 16, bold: true, color: ORANGE });
bullets(s, [
  ["Method: ", "decentralized ADMM, with gradient tracking as the baseline"],
  ["Rounds: ", "synchronous first (exact check vs simulator), asynchronous in Phase 3"],
  ["Faults first: ", "node crash and stragglers, then link loss and delay, then topology change"],
  ["Scope: ", "resilience on the ridge problem is the core; the constrained problem extends it"],
], 5.2, 1.85, 4.3, 2.4, { fontSize: 13, paraSpaceAfter: 6 });
box(s, 0.5, 4.3, 9, 0.55, NAVY);
label(s, "Thank you · code, results and logs: github.com/Abubakar17/edge-fl-testbed", 0.5, 4.3, 9, 0.55,
  { fontSize: 14, bold: true, color: WHITE });
say(s, "Summary and path forward", "0:45",
  "To sum up. The testbed works: boards talk gRPC at close to the raw link speed. The federated ADMM is " +
  "validated: it reaches the exact optimum on x86 and ARM. It now runs on real boards and matches the " +
  "simulation. And the main lesson is that the number of rounds and the slowest client, not the " +
  "computation, set the cost, which is why decentralized graphs and resilience come next.\n\n" +
  "On the right is the path I propose. For the method, decentralized ADMM, because it is the natural " +
  "graph version of the ADMM I have already validated, with gradient tracking as the baseline to compare " +
  "against. Synchronous rounds first, so every run can still be checked exactly against the simulator; " +
  "asynchronous rounds come in phase three. For the faults, I'd start with node crashes and stragglers, " +
  "because they hit the star's single point of failure and the slow N2L I've already measured, then link " +
  "loss and delay, and topology changes last. And for scope, resilience on the ridge problem is the core " +
  "result, with the constrained problem as the extension once it arrives.\n\n" +
  "If that matches your priorities, it is the plan until February. All code, results and logs are in the " +
  "repository. Thank you, I'm happy to take questions.");

const MAIN = notes.length;
// ===== Backup slides =====
s = content("Backup B1", "Rounds to 10⁻⁸ for every ρ, N and split (contiguous / shuffled)");
table(s, [
  ["ρ", "0.3", "0.8", "1.5", "3", "6", "10", "30"],
  ["N = 1", "95", "39", "36", "62", "116", "187", "544"],
  ["N = 2", "– / –", "1157 / 1677", "591 / 867", "196 / 348", "289 / 318", "389 / 458", "1080 / 1084"],
  ["N = 3", "– / –", "1285 / 1725", "640 / 875", "276 / 305", "427 / 461", "625 / 645", "1616 / 1636"],
  ["N = 6", "– / –", "1168 / 1320", "493 / 580", "501 / 492", "805 / 801", "1138 / 1203", "– / –"],
], 0.5, 1.6, 9, [0.9, 0.9, 1.25, 1.1, 1.1, 1.1, 1.2, 1.45]);
txt(s, "– = not reached within 3000 rounds. Laptop run 2026-11-27; identical round counts on the H3+ and n2l-1.",
  0.5, 3.9, 9, 0.5, { fontSize: 12, color: MUTED });
say(s, "Backup B1: rho table", "—", "(Backup for questions on the rho sweep.)");

s = content("Backup B2", "Node-step time on each machine (Woodbury, median of 1000 calls)");
table(s, [
  ["Rows per node", "Laptop", "H3+ (x86)", "n2l-1 (ARM)"],
  ["10–11 (N = 6)", "41–43 µs", "59–62 µs", "183–192 µs"],
  ["20–21 (N = 3)", "45–61 µs", "74–77 µs", "258–270 µs"],
  ["31 (N = 2)", "70 µs", "94 µs", "367 µs"],
  ["62 (N = 1)", "102 µs", "173 µs", "855 µs"],
  ["Dense 2000 × 2000", "0.97 ms", "3.2 ms", "4.0 ms"],
], 0.5, 1.6, 9, [2.7, 2.1, 2.1, 2.1]);
txt(s, "The N2L is 3–4× slower than the H3+ per node step; messaging costs 2.6–4.6 ms per round.",
  0.5, 4.0, 9, 0.5, { fontSize: 12, color: MUTED });
say(s, "Backup B2: board timings", "—", "(Backup for questions on compute time per board.)");

s = content("Backup B3", "Phase 1 gRPC results between the H3+ and the N2L");
table(s, [
  ["", "1 KB call", "4 MB", "50 MB", "Bandwidth at 50 MB"],
  ["Echo, N2L client", "1.82 ms", "237 ms", "2.97 s", "282 Mbit/s (≈ 90 % of raw TCP)"],
  ["Download to N2L", "1.71 ms", "112 ms", "1.46 s", "287 Mbit/s (86 % of iperf3)"],
  ["Upload from N2L", "1.74 ms", "133 ms", "1.61 s", "261 Mbit/s (89 % of iperf3)"],
], 0.5, 1.6, 9, [2.0, 1.3, 1.2, 1.2, 3.3]);
txt(s, "Echo model, N2L client: time ≈ 1.7 ms + 2 × size ÷ 285 Mbit/s (within 4 % from 1 KB to 50 MB).",
  0.5, 3.4, 9, 0.5, { fontSize: 12, color: MUTED });
say(s, "Backup B3: Phase 1 numbers", "—", "(Backup for questions on the Phase 1 measurements.)");

// ---------- Write deck and script ----------
pres.writeFile({ fileName: DECK }).then(() => {
  const lines = [
    "# Speaker script: mid-project progress, December 2026", "",
    "The same text is in the speaker notes of each slide (PowerPoint: View → Notes, or Presenter View).",
    `Target: about 11 minutes for slides 1 to ${MAIN}. Slides ${MAIN + 1} to ${notes.length} are backup for questions.`,
    "Times in brackets are a guide for a calm pace.", "",
  ];
  notes.forEach(([t, m, sc], i) => {
    lines.push(`## Slide ${i + 1}: ${t}` + (m !== "—" ? ` (${m})` : ""), "", sc, "");
  });
  fs.writeFileSync(SCRIPT, lines.join("\n"));
  console.log("wrote", DECK, "and", SCRIPT);
});
