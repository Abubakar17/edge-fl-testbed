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
pres.title = "Edge FL testbed: mid-project progress";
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
txt(s, "Distributed optimization on a real edge testbed", 0.7, 1.3, 8.6, 1.4,
  { fontSize: 34, bold: true, color: WHITE, valign: "bottom" });
txt(s, "What is built and measured so far, and what comes next", 0.7, 2.8, 8.6, 0.5,
  { fontSize: 18, color: LIGHT });
txt(s, [
  { text: "Syed Muhammad Abubakar", options: { bold: true, color: WHITE, breakLine: true } },
  { text: "Supervisor: Prof. Giulio Ferro  ·  University of Genoa  ·  December 2026",
    options: { color: LIGHT } },
], 0.7, 3.9, 8.6, 0.8, { fontSize: 15 });
say(s, "Title", "0:20",
  "Good morning. I'm Abubakar, and this is the mid-project progress report for my project " +
  "work with Professor Ferro. In about ten minutes I'll show what I have built and measured so " +
  "far, what I learned from it, and the plan for the rest of the project.");

// ===== 2. Goal =====
s = content("Goal", "Measure how distributed optimization behaves on real, heterogeneous edge boards");
box(s, 0.5, 1.45, 9, 1.05, TINT, LIGHT);
txt(s, [
  { text: "Research question  ", options: { bold: true, color: BLUE } },
  { text: "How does graph-based optimization behave on real edge boards when nodes crash, " +
    "links degrade, some nodes are slow or the topology changes, compared with a classic " +
    "star with one coordinator?", options: { color: NAVY } },
], 0.7, 1.55, 8.6, 0.9, { fontSize: 16, valign: "middle" });
txt(s, "What theory assumes", 0.5, 2.75, 4.3, 0.35, { fontSize: 16, bold: true, color: NAVY });
bullets(s, [
  "Every node and every link works",
  "All nodes are equally fast",
  "Tested in one process that pretends to be many nodes",
], 0.5, 3.15, 4.3, 1.7);
txt(s, "What real hardware adds", 5.2, 2.75, 4.3, 0.35, { fontSize: 16, bold: true, color: ORANGE });
bullets(s, [
  "ARM boards 3–4× slower than the x86 board",
  "Every message costs milliseconds",
  "Nodes and links can fail; a coordinator can stop everything",
], 5.2, 3.15, 4.3, 1.7);
say(s, "Goal", "0:50",
  "The project is a testbed: a small network of real edge boards on which I run distributed " +
  "optimization and measure how it behaves.\n\n" +
  "The question behind it is this: how does graph-based optimization, where nodes only talk to " +
  "their neighbours, behave on real hardware when things go wrong, when nodes crash, links get " +
  "worse, or some nodes are slow? And how does that compare with the classic star, where one " +
  "coordinator collects everything?\n\n" +
  "On the left is what the theory usually assumes: everything works, everyone is equally fast, " +
  "and experiments run in one process. On the right is what real boards add, and you'll see " +
  "each of these in my measurements. None of it shows up in a simulation, so it has to be " +
  "measured on hardware.");

// ===== 3. Where I am =====
s = content("Roadmap", "Where I am: Phases 0 and 1 and steps 2.0–2.2 are done; 2.3 is next");
const phases = [
  ["0", "Setup", "Repo, boards, network", "done"],
  ["1", "Communication", "gRPC cost between boards", "done"],
  ["2", "Distributed optimization", "2.0–2.2 done · 2.3–2.4 next", "now"],
  ["3", "Resilience", "Fault injection on the boards", "todo"],
  ["4", "Constrained problem", "Problem from Prof. Ferro", "todo"],
  ["5", "Write-up", "Report, before 15 Feb", "todo"],
];
const pw = 1.45, pg = 0.06;
s.addShape(pres.shapes.LINE, { x: 0.6, y: 2.05, w: 8.8, h: 0, line: { color: LIGHT, width: 3 } });
phases.forEach(([n, name, sub, st], i) => {
  const x = 0.5 + i * (pw + pg);
  const fill = st === "done" ? NAVY : st === "now" ? ORANGE : WHITE;
  const line = st === "todo" ? LIGHT : fill;
  s.addShape(pres.shapes.OVAL, { x: x + pw / 2 - 0.3, y: 1.75, w: 0.6, h: 0.6,
    fill: { color: fill }, line: { color: line, width: 2 } });
  label(s, n, x + pw / 2 - 0.3, 1.75, 0.6, 0.6,
    { fontSize: 18, bold: true, color: st === "todo" ? NAVY : WHITE, margin: 0 });
  label(s, name, x, 2.5, pw, 0.55, { fontSize: 14, bold: true, color: NAVY });
  label(s, sub, x, 3.05, pw, 0.7, { fontSize: 12, color: MUTED, valign: "top" });
  const tag = st === "done" ? "✓ Done" : st === "now" ? "In progress" : "Planned";
  label(s, tag, x, 3.75, pw, 0.3, { fontSize: 12, bold: true,
    color: st === "done" ? GREEN : st === "now" ? ORANGE : MUTED });
});
callout(s, "Direction set with Prof. Ferro on 11 Dec: graph-based, resilience-focused, " +
  "engineering problems (no deep learning)", 0.5, 4.3, 9, 0.5);
say(s, "Where I am", "0:40",
  "Here is the whole project on one line.\n\n" +
  "Phase zero, setting up the repository and the boards, and phase one, measuring " +
  "communication, are done. In phase two, distributed optimization, the first three steps are " +
  "done, including the first run on real boards last week. The two remaining steps move it from " +
  "a star to general graphs. Phase three, the resilience experiments, is the main contribution; " +
  "phase four applies everything to a constrained problem; and phase five is the write-up by " +
  "mid-February.\n\n" +
  "The direction comes from our meeting on the eleventh of December: graph-based, focused on " +
  "resilience, on engineering problems rather than deep learning.");

// ===== 4. Testbed =====
s = content("Phase 0 · Testbed", "The testbed: one x86 coordinator and ARM boards on a private gigabit subnet");
// lab + H3
box(s, 0.5, 1.6, 1.5, 0.75, "F3F3F3", "CCCCCC");
label(s, "Lab network\n(internet)", 0.5, 1.6, 1.5, 0.75, { fontSize: 12, color: MUTED });
arrow(s, 2.0, 1.97, 0.55, 0, MUTED, { line: { color: MUTED, width: 1.5 } });
box(s, 2.55, 1.45, 2.3, 1.05, NAVY);
label(s, [
  { text: "ODROID-H3+", options: { bold: true, breakLine: true } },
  { text: "x86_64 · 4 cores · 8 GB\nCoordinator, NAT, time server", options: { fontSize: 11 } },
], 2.55, 1.45, 2.3, 1.05, { color: WHITE });
// switch
s.addShape(pres.shapes.LINE, { x: 3.7, y: 2.5, w: 0, h: 0.45, line: { color: MUTED, width: 2 } });
box(s, 2.55, 2.95, 2.3, 0.55, TINT, LIGHT);
label(s, "Gigabit switch · 192.168.50.0/24", 2.55, 2.95, 2.3, 0.55, { fontSize: 11, color: NAVY, bold: true });
s.addShape(pres.shapes.LINE, { x: 3.7, y: 3.5, w: 0, h: 0.3, line: { color: MUTED, width: 2 } });
s.addShape(pres.shapes.LINE, { x: 1.15, y: 3.8, w: 5.1, h: 0, line: { color: MUTED, width: 2 } });
[[0.4, "Laptop", "controls runs only\n(100 Mbit/s port)", "F3F3F3", MUTED],
 [2.6, "ODROID-N2L #1", "arm64 · USB 2.0 Ethernet\n≈ 300 Mbit/s", BLUE, WHITE],
 [4.8, "More N2Ls", "Ansible: one command\nfor all boards", WHITE, BLUE]].forEach(([x, t, sub, f, c]) => {
  s.addShape(pres.shapes.LINE, { x: x + 0.75, y: 3.8, w: 0, h: 0.2, line: { color: MUTED, width: 2 } });
  box(s, x, 4.0, 1.5 + (x > 2 ? 0.2 : 0), 0.85, f, f === WHITE ? BLUE : f);
  label(s, [{ text: t, options: { bold: true, breakLine: true } },
    { text: sub, options: { fontSize: 10 } }], x, 4.0, 1.5 + (x > 2 ? 0.2 : 0), 0.85,
  { fontSize: 12, color: c });
});
txt(s, "Measured baseline", 6.9, 1.5, 2.6, 0.3, { fontSize: 14, bold: true, color: NAVY });
bullets(s, [
  ["0.48 ms ", "round trip H3+ ↔ N2L, 0 % loss"],
  ["335 / 294 Mbit/s ", "H3+ → N2L / N2L → H3+"],
  ["Tests pass ", "on x86_64 and arm64"],
  ["Clocks agree to 0.1–1 ms ", "so times are only measured on one board"],
], 6.9, 1.9, 2.6, 3.0, { fontSize: 13 });
say(s, "Testbed", "0:50",
  "This is the testbed as it runs today.\n\n" +
  "The coordinator is an ODROID-H3+, an x86 board with four cores. Besides running the " +
  "coordinator, it gives the other boards internet access through NAT, and it is their time " +
  "server, because the ARM boards have no clock battery.\n\n" +
  "All boards sit on their own subnet behind one gigabit switch. The ARM boards are ODROID-N2Ls. " +
  "They connect through a USB 2.0 Ethernet adapter, because USB 3.0 adapters are reported as " +
  "unreliable on that board, and that limits them to about 300 megabits per second. The laptop " +
  "only controls the runs: its port is 100 megabits, so it never takes part in measurements.\n\n" +
  "On the right is the raw baseline: half a millisecond round trip, about 300 megabits each way. " +
  "The test suite passes on both architectures, and an Ansible playbook brings up the remaining " +
  "boards with one command.");

// ===== 5. Repository structure =====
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
say(s, "Repository structure", "1:10",
  "Before the results, a word on how the project is organised, because a lot of the " +
  "reliability of the results comes from this.\n\n" +
  "On the left is the repository. The library code lives in src, with one package per layer: " +
  "comms for the gRPC layer of phase one, distopt for the optimization of phase two, and " +
  "packages for metrics and shared utilities. The experiments folder has one folder per phase, " +
  "each with its own scripts, config file and a README that is the living document for that " +
  "phase: plan, results and decisions.\n\n" +
  "On the right are the principles behind it. Reusable code is kept apart from experiment " +
  "scripts. Nothing about the hardware is hardcoded: boards, addresses and parameters come from " +
  "YAML configs. Every run writes its own folder named after the time, the machine and the " +
  "kind of run, with a meta file that records the settings and software versions, so any number " +
  "in this talk can be traced back to the run that produced it. Dependencies are locked, the " +
  "same Docker image builds for x86 and ARM, Ansible provisions the boards, and the tests run " +
  "on every push. And the docs folder holds the plan, a dated engineering log, the setup guide " +
  "and the tracker.");

// ===== 6. Phase 1 =====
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
callout(s, "Optimization vectors are 16 KB → the fixed cost dominates, so the number of rounds sets the run time",
  5.7, 4.15, 3.8, 0.75);
say(s, "Phase 1: communication", "1:00",
  "Phase one asked: what does it cost to send a message from one board to another?\n\n" +
  "I wrote a small gRPC service with echo, upload and download calls, and sent messages from one " +
  "kilobyte to fifty megabytes between the H3+ and the N2L. The grey bars are the raw network " +
  "from iperf3; the blue bars are gRPC with a fifty-megabyte message. gRPC gets 86 to 89 percent " +
  "of the raw link, so for big messages the software adds little; the USB adapter is the limit.\n\n" +
  "Small messages behave differently. A one-kilobyte call costs about 1.7 milliseconds when the " +
  "H3+ is the server, and 3.7 when an N2L is the server, so it is the CPU, not the network. A " +
  "simple model, a fixed cost plus size over bandwidth, predicts every measurement within four " +
  "percent.\n\n" +
  "The consequence for the rest of the project: the vectors we exchange in optimization are only " +
  "16 kilobytes, so the fixed cost dominates and the number of rounds decides how long a run takes.");

// ===== 7. Phase 2 method =====
s = content("Phase 2 · Method", "Star consensus ADMM on a ridge problem whose exact optimum is known");
txt(s, "Validation problem (from Prof. Ferro)", 0.5, 1.45, 4.4, 0.35, { fontSize: 15, bold: true, color: NAVY });
box(s, 0.5, 1.85, 4.4, 0.6, TINT, LIGHT);
label(s, "min  ½‖Ax − b‖² + ½ xᵀ diag(λ) x", 0.5, 1.85, 4.4, 0.6,
  { fontFace: "Cambria Math", fontSize: 17, color: NAVY });
bullets(s, [
  ["Data: ", "colon-cancer gene expression, 62 patients × 2000 genes"],
  ["Every λ > 0: ", "one exact minimizer x*, from a closed form"],
  ["Every run is scored ", "by its distance to x*"],
  ["Rows split over N nodes; ", "raw data never leaves a node"],
], 0.5, 2.6, 3.9, 2.3, { fontSize: 13 });
// star diagram
box(s, 6.15, 1.5, 2.1, 0.75, NAVY);
label(s, [{ text: "Coordinator", options: { bold: true, breakLine: true } },
  { text: "sums wᵢ in fixed order, solves for z", options: { fontSize: 10 } }],
6.15, 1.5, 2.1, 0.75, { color: WHITE, fontSize: 13 });
[5.15, 6.7, 8.25].forEach((x, i) => {
  box(s, x - 0.6, 3.6, 1.2, 0.7, BLUE);
  label(s, [{ text: `Node ${i + 1}`, options: { bold: true, breakLine: true } },
    { text: "own rows Aᵢ, bᵢ", options: { fontSize: 10 } }], x - 0.6, 3.6, 1.2, 0.7,
  { color: WHITE, fontSize: 13 });
  const cx = 7.2;
  arrow(s, Math.min(cx, x) - 0.08, 2.3, Math.abs(cx - x), 1.25, ORANGE,
    { flipH: x < cx, line: { color: ORANGE, width: 1.75, endArrowType: "triangle" } });
});
label(s, "z ↓  wᵢ ↑\n16 KB each,\nevery round", 4.7, 1.45, 1.35, 0.8,
  { fontSize: 11, color: ORANGE, bold: true, align: "right" });
txt(s, "Woodbury: each node solves an mᵢ × mᵢ system (10–31 rows) instead of 2000 × 2000: ≈ 40× faster",
  5.0, 4.4, 4.5, 0.5, { fontSize: 12, color: MUTED });
cite(s, "Alon et al., PNAS 1999 (data) · Boyd et al., Found. Trends ML 2011 (consensus ADMM)");
say(s, "Phase 2: method", "1:00",
  "Phase two needs a problem where we know the exact answer, so that every distributed run can be " +
  "checked. Professor Ferro gave me a weighted ridge regression on the colon-cancer gene-expression " +
  "data: 62 patients and 2000 genes. Because every weight is positive it has exactly one " +
  "minimizer, which I compute directly from a closed form. Every distributed run is scored by its " +
  "distance to it.\n\n" +
  "To distribute it, I split the rows across N nodes, and each node keeps its rows private. The " +
  "algorithm is consensus ADMM in the star form from Boyd's monograph. Each round, the coordinator " +
  "sends the consensus vector z to every node; each node solves a small local problem and sends " +
  "back one vector, w-i; the coordinator adds them in a fixed order and computes the new z. Both " +
  "messages are 16 kilobytes.\n\n" +
  "With the Woodbury identity, a node solves a system the size of its own rows instead of 2000 by " +
  "2000, which is about forty times faster.");

// ===== 8. Phase 2 simulation =====
s = content("Phase 2 · Simulation (steps 2.0–2.1)", "Exact optimum to 10⁻¹², and ρ must be tuned per number of nodes");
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
  ["More nodes, more rounds: ", "each node sees fewer rows"],
], 6.0, 1.45, 3.5, 3.4, { fontSize: 14 });
say(s, "Phase 2: simulation", "1:00",
  "Before going on hardware I checked correctness in simulation. With one node, the distributed " +
  "code gives exactly the same numbers as the centralized reference, bit for bit. With two to six " +
  "nodes it reaches the exact optimum with an error of about two times ten to the minus twelve, " +
  "and the number of rounds is identical on the laptop, the H3+ and the N2L.\n\n" +
  "The chart shows the parameter that matters most, the penalty rho. Horizontally is rho, " +
  "vertically the rounds needed to reach ten to the minus eight, on a log scale. For one node, " +
  "the 0.8 from the original script is near the best. But with two or more nodes it needs about " +
  "twelve hundred rounds, while rho around three needs two to five hundred. The curve is " +
  "U-shaped: too small and the nodes take long to agree, too large and each round makes little " +
  "progress. Since rounds set the run time, this choice matters more than faster computation.");

// ===== 9. Step 2.2 on the boards =====
const L22 = ["N2L, N = 1\n1.66 + 4.63 ms", "N2L, N = 2\n1.05 + 2.98 ms", "H3+ worker, N = 2\n0.20 + 3.94 ms"];
s = content("Phase 2 · Step 2.2 on the boards (11 Dec)", "Real multi-board run matches the simulator to 2.5 × 10⁻¹², and the N2L is the straggler");
s.addChart(pres.charts.BAR, [
  { name: "Compute", labels: L22, values: [1.66, 1.05, 0.20] },
  { name: "Exchange + waiting", labels: L22, values: [4.63, 2.98, 3.94] },
], Object.assign({}, chartBase, {
  x: 0.4, y: 1.45, w: 5.0, h: 3.45, barDir: "bar", barGrouping: "stacked", barGapWidthPct: 50,
  chartColors: [NAVY, "BFBFBF"], showLegend: true, legendPos: "b",
  catAxisLabelFontSize: 11,
  valAxisMinVal: 0, valAxisMaxVal: 7, valAxisMajorUnit: 1,
  showValAxisTitle: true, valAxisTitle: "ms per round (median)",
}));
txt(s, "Coordinator on the H3+, ρ = 3, 300 rounds", 5.7, 1.45, 3.8, 0.3,
  { fontSize: 12, color: MUTED, italic: true });
bullets(s, [
  ["Correct on hardware: ", "within 2.5 × 10⁻¹² of the simulator, same round to 10⁻⁸ (62 and 196)"],
  ["Straggler measured: ", "the N2L arrives last in 298 of 300 rounds"],
  ["Barrier cost: ", "the H3+ worker computes for 0.2 ms, then waits ≈ 3.9 ms for the N2L"],
], 5.7, 1.85, 3.8, 2.3, { fontSize: 14 });
callout(s, "Each round runs at the pace of the slowest node", 5.7, 4.2, 3.8, 0.6);
say(s, "Step 2.2 on the boards", "1:00",
  "This is new since our last meeting: the star ADMM now runs over gRPC on the real boards. The " +
  "coordinator is on the H3+; I ran one worker on the N2L, then two workers, one on the N2L and " +
  "one on the H3+.\n\n" +
  "First, correctness: every program's iterates are within 2.5 times ten to the minus twelve of " +
  "the simulator, and it converges in exactly the same round. It is not bit-identical, and that " +
  "is expected, because x86 and ARM round floating point slightly differently.\n\n" +
  "Second, the chart: for each worker, time per round split into computing, in dark blue, and " +
  "exchanging and waiting, in grey. Computing is a small part everywhere. And look at the H3+ " +
  "worker: it computes in 0.2 milliseconds and then waits almost four for the N2L, which arrives " +
  "last in 298 of 300 rounds. That is the synchronous barrier of the star, measured for the first " +
  "time on real hardware.");

// ===== 10. Lessons =====
s = content("Lessons", "Three lessons that shape the next phases");
[
  ["Rounds, not compute, set the cost", "Communication is ≈ 90 % of a round. Fewer rounds (good ρ, better graphs) beat faster maths.", BLUE],
  ["The slowest node sets the pace", "In a synchronous star, everyone waits for the N2L, and losing the coordinator stops everything.", ORANGE],
  ["Exactness needs rules", "Fixed summation order, float64 everywhere; bit-identity only on one machine, 10⁻⁹ across CPUs.", NAVY],
].forEach(([h, d, c], i) => {
  const x = 0.5 + i * 3.05;
  box(s, x, 1.55, 2.85, 3.1, TINT, TINT);
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.55, w: 2.85, h: 0.1, fill: { color: c }, line: { color: c } });
  label(s, String(i + 1), x + 0.2, 1.85, 0.6, 0.6, { fontSize: 28, bold: true, color: c, align: "left", margin: 0 });
  txt(s, h, x + 0.2, 2.5, 2.45, 0.8, { fontSize: 17, bold: true, color: NAVY });
  txt(s, d, x + 0.2, 3.3, 2.45, 1.3, { fontSize: 13 });
});
say(s, "Lessons", "0:40",
  "Three lessons from all this.\n\n" +
  "One: communication is about ninety percent of a round, so the number of rounds, not the " +
  "computation, sets the cost.\n\n" +
  "Two: in a synchronous star, every round waits for the slowest node, and if the coordinator " +
  "fails, everything stops. That is exactly the motivation for going decentralized and studying " +
  "resilience.\n\n" +
  "Three: exact comparisons need rules. I sum in a fixed order and use double precision " +
  "everywhere, and I only require bit-identical results on a single machine, because different " +
  "processors round differently.");

// ===== 11. Next =====
s = content("What comes next", "Next: decentralized graphs, then fault injection on the boards");
const steps = [
  ["Late Dec", "2.3 Decentralized simulator", "Decentralized ADMM vs gradient tracking on ring, grid, complete and random graphs"],
  ["Late Dec – Jan", "2.4 Peer-to-peer node", "Every board is client and server; neighbours from a topology file; all boards via Ansible"],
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
callout(s, "Hypothesis: the star stops when its coordinator fails; graphs slow down but keep going",
  0.5, 4.4, 9, 0.5);
cite(s, "Shi et al., IEEE TSP 2014 (decentralized ADMM) · Nedić, Olshevsky, Shi, SIAM J. Optim. 2017 (gradient tracking)");
say(s, "What comes next", "1:10",
  "Here is the plan from now to February.\n\n" +
  "Next is step 2.3: a decentralized simulator with no coordinator. I'll implement decentralized " +
  "ADMM and compare it with gradient tracking on rings, grids, complete and random graphs. Then " +
  "2.4 turns it into a real peer-to-peer program, where every board is both client and server and " +
  "only talks to its neighbours, deployed on all boards with Ansible.\n\n" +
  "January, which is lighter because of exams, is for phase three, the resilience experiments. On " +
  "the right is the design: five kinds of fault, crashing a node, cutting a link, adding delay or " +
  "loss with Linux netem, using the slow N2Ls as stragglers, and changing the topology mid-run, " +
  "each on four topologies. Every time I measure whether it still converges, how close it gets, " +
  "and how fast it recovers.\n\n" +
  "My hypothesis is that the star stops when its coordinator fails, while graphs slow down but keep " +
  "going. Phase four applies the same machinery to the constrained problem, and the first half of " +
  "February is the write-up.");

// ===== 12. Summary & questions =====
s = content("Summary", "Summary and questions for you");
txt(s, "So far", 0.5, 1.45, 4.4, 0.35, { fontSize: 16, bold: true, color: NAVY });
bullets(s, [
  ["Testbed works: ", "gRPC at 86–89 % of the link, ≈ 1.7 ms per small message"],
  ["ADMM validated: ", "exact optimum to 10⁻¹², identical on x86 and ARM"],
  ["On real boards: ", "matches simulation; straggler and barrier measured"],
], 0.5, 1.85, 4.4, 2.0, { fontSize: 14 });
txt(s, "Your input would help on", 5.2, 1.45, 4.3, 0.35, { fontSize: 16, bold: true, color: ORANGE });
bullets(s, [
  "Decentralized ADMM, gradient tracking, or both?",
  "Synchronous rounds first, asynchronous later?",
  "Which failures matter most?",
  "Constrained problem: when, how big, reference solution?",
], 5.2, 1.85, 4.3, 2.2, { fontSize: 14 });
box(s, 0.5, 4.2, 9, 0.6, NAVY);
label(s, "Thank you · code, results and logs: github.com/Abubakar17/edge-fl-testbed", 0.5, 4.2, 9, 0.6,
  { fontSize: 14, bold: true, color: WHITE });
say(s, "Summary and questions", "0:40",
  "To sum up. The testbed works: boards talk gRPC at close to the raw link speed, and a small " +
  "message costs about 1.7 milliseconds. The distributed ADMM is validated: it reaches the exact " +
  "optimum and behaves the same on x86 and ARM. And it now runs on the real boards, matching the " +
  "simulation, with the straggler effect measured.\n\n" +
  "On the right are four decisions where your input would help: which decentralized algorithm, " +
  "whether synchronous rounds are fine to start with, which failures matter most, and the details " +
  "of the constrained problem.\n\n" +
  "All code, results and logs are in the repository. Thank you, I'm happy to take questions.");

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
    "Target: about 10 minutes for slides 1 to 12. Slides 13 to 15 are backup for questions.",
    "Times in brackets are a guide for a calm pace.", "",
  ];
  notes.forEach(([t, m, sc], i) => {
    lines.push(`## Slide ${i + 1}: ${t}` + (m !== "—" ? ` (${m})` : ""), "", sc, "");
  });
  fs.writeFileSync(SCRIPT, lines.join("\n"));
  console.log("wrote", DECK, "and", SCRIPT);
});
