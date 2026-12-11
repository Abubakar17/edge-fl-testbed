// Builds the progress-report deck and the matching speaker script.
// Content rules come from the academic-pptx skill (action titles, one exhibit per slide,
// >= 20 pt body where possible, citations, conclusions last), file mechanics from the pptx skill.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const OUT_DIR = process.argv[2];
const DECK = path.join(OUT_DIR, "progress_report_2026-12.pptx");
const SCRIPT = path.join(OUT_DIR, "progress_report_2026-12_script.md");

// ---------- Theme: academic defaults (navy, mid-blue) + one orange for emphasis ----------
const THEME = {
  name: "Edge FL Progress",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "2D2D2D", lt1: "FFFFFF", dk2: "1F4E79", lt2: "EEF3F8",
    accent1: "2E75B6", accent2: "C55A11", accent3: "777777",
    accent4: "A0BBDD", accent5: "CCCCCC", accent6: "FFF2CC",
    hlink: "2E75B6", folHlink: "1F4E79",
  },
};
const H = THEME.colors; // hex, only for options that require hex (chart colors, grid lines)

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Edge FL testbed: progress report";
pres.author = "Syed Muhammad Abubakar";
const C = pres.SchemeColor;
const NAVY = C.text2, BLUE = C.accent1, ORANGE = C.accent2, MUTED = C.accent3, TINT = C.background2;

// ---------- Layouts ----------
pres.defineSlideMaster({
  title: "TITLE_DARK",
  background: { color: H.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.0, w: 8.6, h: 2.0,
      fontSize: 30, bold: true, color: C.background1, valign: "bottom", align: "left" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.7, y: 3.35, w: 8.6, h: 1.5,
      fontSize: 16, color: C.accent4, valign: "top", align: "left" }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: H.lt1 },
  objects: [
    { placeholder: { options: { name: "kicker", type: "body", x: 0.5, y: 0.18, w: 9.0, h: 0.3,
      fontSize: 12, bold: true, color: C.accent1, valign: "middle", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.48, w: 9.0, h: 0.9,
      fontSize: 24, bold: true, color: C.text2, valign: "top", align: "left", margin: 0 }, text: "" } },
    { text: { text: "S. M. Abubakar  ·  Edge FL testbed: progress report  ·  December 2026",
      options: { x: 0.5, y: 5.28, w: 7.0, h: 0.25, fontSize: 10, color: C.accent3, margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.28, w: 0.5, h: 0.25, fontSize: 10, color: C.accent3, align: "right" },
});
pres.defineSlideMaster({
  title: "CLOSING_DARK",
  background: { color: H.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9.0, h: 0.5,
      fontSize: 22, bold: false, color: C.accent4, valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});

// ---------- Helpers ----------
const notes = []; // [slide title, script] in slide order, for the script file
function say(slide, title, script) { slide.addNotes(script); notes.push([title, script]); }

function content(section, kicker, title) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(kicker, { placeholder: "kicker" });
  s.addText(title, { placeholder: "title" });
  return s;
}
// items: string, or [boldLead, rest]
function bullets(s, items, o) {
  const runs = [];
  items.forEach((it, i) => {
    const last = i === items.length - 1;
    if (Array.isArray(it)) {
      runs.push({ text: it[0], options: { bold: true, bullet: true } });
      runs.push({ text: it[1], options: { breakLine: !last } });
    } else {
      runs.push({ text: it, options: { bullet: true, breakLine: !last } });
    }
  });
  s.addText(runs, Object.assign({ fontSize: 20, color: C.text1, paraSpaceAfter: 10,
    valign: "top", isTextBox: true }, o));
}
function cite(s, text) {
  s.addText(text, { x: 0.5, y: 4.95, w: 9.0, h: 0.28, fontSize: 12, color: MUTED,
    margin: 0, valign: "middle", isTextBox: true, objectName: "Citation" });
}
function box(s, x, y, w, h, fill, line, name, dash) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.08, objectName: name,
    fill: { color: fill }, line: { color: line || fill, width: 1.25, dashType: dash || "solid" } });
}
function label(s, text, x, y, w, h, o) {
  s.addText(text, Object.assign({ x, y, w, h, fontSize: 14, color: C.text1, align: "center",
    valign: "middle", margin: 2, isTextBox: true }, o));
}
function line(s, x, y, w, h, o) {
  s.addShape(pres.shapes.LINE, Object.assign({ x, y, w, h, line: { color: H.accent3, width: 1.5 } }, o));
}
const chartText = {
  catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt", dataLabelFontFace: "+mn-lt",
  legendFontFace: "+mn-lt", valAxisTitleFontFace: "+mn-lt", catAxisTitleFontFace: "+mn-lt",
  catAxisLabelColor: H.dk1, valAxisLabelColor: H.accent3, dataLabelColor: H.dk1,
  catAxisLabelFontSize: 14, valAxisLabelFontSize: 12, dataLabelFontSize: 14, legendFontSize: 14,
  valAxisTitleFontSize: 14, valAxisTitleColor: H.accent3,
  valGridLine: { color: "E2E8F0", size: 0.5 }, catGridLine: { style: "none" },
};
function callout(s, text, x, y, w, h) {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.06, objectName: "Callout",
    fill: { color: C.accent6 }, line: { color: H.accent2, width: 1 } });
  s.addText(text, { x, y, w, h, fontSize: 14, bold: true, color: ORANGE, align: "center",
    valign: "middle", margin: 2, isTextBox: true });
}

// =====================================================================
// 1. Title
pres.addSection({ title: "Introduction" });
let s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Introduction" });
s.addText("Testing distributed optimization on real edge hardware: what works so far, and the road to resilience experiments",
  { placeholder: "title" });
s.addText([
  { text: "Project work (6 CFU)  ·  Progress report  ·  December 2026", options: { breakLine: true } },
  { text: "Syed Muhammad Abubakar  ·  Supervisor: Prof. Giulio Ferro", options: { breakLine: true, color: C.background1 } },
  { text: "University of Genoa", options: {} },
], { placeholder: "body" });
say(s, "Title",
`Good morning. I'm Abubakar, and this is a progress report on my project work with Professor Ferro.

The project is a testbed: a small network of real edge boards on which I run distributed optimization algorithms and measure how they behave. In the next fifteen minutes I'll show what is built and measured so far, what I learned from it, and how the plan changed after our last meeting. I'll finish with the next steps and a few questions where I need your input.`);

// 2. Motivation
s = content("Introduction", "Motivation",
  "Distributed optimization is usually studied in simulation, but real edge hardware is slow, uneven and unreliable");
box(s, 0.5, 1.55, 4.3, 3.2, TINT, null, "Situation card");
s.addText([
  { text: "What we know", options: { bold: true, color: BLUE, fontSize: 18, breakLine: true } },
  { text: "Consensus ADMM and federated learning converge, with proofs, when every node and link works", options: { breakLine: true } },
  { text: "Most results come from a single machine that simulates the nodes", options: {} },
], { x: 0.7, y: 1.7, w: 3.9, h: 2.9, fontSize: 18, color: C.text1, valign: "top", paraSpaceAfter: 12, isTextBox: true });
box(s, 5.2, 1.55, 4.3, 3.2, C.background1, H.accent2, "Complication card");
s.addText([
  { text: "What simulation hides", options: { bold: true, color: ORANGE, fontSize: 18, breakLine: true } },
  { text: "Boards differ: our ARM board is 3–4× slower than our x86 board", options: { bullet: true, breakLine: true } },
  { text: "Links drop, delay and lose packets", options: { bullet: true, breakLine: true } },
  { text: "A coordinator is a single point of failure", options: { bullet: true } },
], { x: 5.4, y: 1.7, w: 3.9, h: 2.9, fontSize: 18, color: C.text1, valign: "top", paraSpaceAfter: 12, isTextBox: true });
cite(s, "Boyd et al. (2011); McMahan et al. (2017). Board speeds: own measurements, Phase 2.1.");
say(s, "Motivation",
`Why build a testbed at all?

On the left is what we know. Algorithms like consensus ADMM, which Boyd and colleagues describe in their 2011 monograph, and federated learning, from McMahan and colleagues in 2017, come with convergence guarantees. But those guarantees assume that every node and every link works, and most experiments run on one machine that pretends to be many nodes.

On the right is what that hides. Real boards are not equal: in my own measurements the ARM board is three to four times slower than the x86 board. Real links drop, delay and lose packets. And if there is a coordinator, losing it stops everything. None of this shows up in a simulation, so it has to be measured on hardware.`);

// 3. Research question
s = content("Introduction", "Research question",
  "The central question: how does decentralized optimization behave on real boards when things go wrong?");
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 1.0, y: 1.6, w: 8.0, h: 1.75, rectRadius: 0.1, objectName: "Question box",
  fill: { color: TINT }, line: { color: H.accent1, width: 1.5 } });
s.addText("How does graph-based (decentralized) optimization behave on heterogeneous edge boards when nodes crash, links degrade, nodes are slow or the topology changes, compared with a coordinator-based star?",
  { x: 1.25, y: 1.7, w: 7.5, h: 1.55, fontSize: 20, color: NAVY, align: "center", valign: "middle", isTextBox: true });
s.addText([
  { text: "Approach, bottom-up: ", options: { bold: true } },
  { text: "measure communication → validate algorithms against an exact optimum → inject faults → apply to a constrained engineering problem" },
], { x: 0.5, y: 3.65, w: 9.0, h: 1.0, fontSize: 18, color: C.text1, valign: "top", isTextBox: true });
say(s, "Research question",
`So this is the question the project is built around.

How does graph-based, or decentralized, optimization behave on real, heterogeneous edge boards when things go wrong: when nodes crash, links get worse, some nodes are slow, or the topology changes? And how does that compare with the classic star setup, where a coordinator collects everything?

To answer it I work from the bottom up. First I measure what communication between the boards costs. Then I implement the algorithms myself and check them against a problem whose exact answer is known. Only then do I inject faults. And at the end the same machinery is applied to a constrained engineering problem.`);

// 4. Roadmap
s = content("Introduction", "Roadmap",
  "The project builds up in five phases: Phases 0 and 1 are done, and Phase 2 is about half done");
const phases = [
  ["Phase 0", "Setup", "Done 6 Nov", "done"],
  ["Phase 1", "Communication", "Done 20 Nov", "done"],
  ["Phase 2", "Distributed optimization", "2.0, 2.1 done · 2.2–2.4 next", "now"],
  ["Phase 3", "Resilience experiments", "January", "todo"],
  ["Phase 4", "Constrained problem", "When the problem arrives", "todo"],
  ["Phase 5", "Write-up", "1–15 Feb", "todo"],
];
phases.forEach((p, i) => {
  const x = 0.5 + i * 1.52, w = 1.4;
  const fill = p[3] === "done" ? H.dk2 : p[3] === "now" ? H.accent1 : H.lt2;
  const txt = p[3] === "todo" ? NAVY : C.background1;
  box(s, x, 1.85, w, 1.3, fill, p[3] === "todo" ? H.accent5 : fill, "Phase box " + i);
  s.addText([
    { text: p[0], options: { fontSize: 12, breakLine: true } },
    { text: p[1], options: { fontSize: 13, bold: true } },
  ], { x, y: 1.85, w, h: 1.3, color: txt, align: "center", valign: "middle", margin: 4, isTextBox: true });
  s.addText(p[2], { x, y: 3.25, w, h: 0.75, fontSize: 13, color: p[3] === "now" ? ORANGE : MUTED,
    bold: p[3] === "now", align: "center", valign: "top", margin: 2, isTextBox: true });
});
s.addText("▼ we are here", { x: 3.54, y: 1.45, w: 1.4, h: 0.35, fontSize: 14, bold: true, color: ORANGE,
  align: "center", valign: "bottom", margin: 0, isTextBox: true });
const legend = [["Done", H.dk2], ["In progress", H.accent1], ["Planned", H.lt2]];
legend.forEach((l, i) => {
  const x = 0.5 + i * 2.0;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 4.42, w: 0.25, h: 0.25, fill: { color: l[1] },
    line: { color: i === 2 ? H.accent5 : l[1] }, objectName: "Legend " + l[0] });
  s.addText(l[0], { x: x + 0.35, y: 4.37, w: 1.5, h: 0.35, fontSize: 14, color: C.text1, margin: 0,
    valign: "middle", isTextBox: true });
});
say(s, "Roadmap",
`Here is the whole project on one line.

Phase zero was setting up the repository and the boards. Phase one measured communication between the boards. Both are done. Phase two, distributed optimization, is where I am now: the first two steps are done and work in simulation, and the next three move it onto the hardware and onto general graphs. Phase three is the main contribution, the resilience experiments, planned for January. Phase four applies everything to a constrained problem, and phase five is the write-up in the first half of February.

I'll now go through what is done, phase by phase.`);

// 5. Testbed
pres.addSection({ title: "Done so far" });
s = content("Done so far", "Phase 0 · Testbed",
  "A heterogeneous testbed of x86 and ARM boards runs on its own network");
// H3+ and lab network
box(s, 0.5, 1.5, 2.4, 0.9, H.dk2, null, "H3+ box");
label(s, [{ text: "ODROID-H3+", options: { bold: true, breakLine: true } }, { text: "x86_64 · coordinator" }],
  0.5, 1.5, 2.4, 0.9, { color: C.background1 });
box(s, 3.4, 1.6, 1.8, 0.7, C.background1, H.accent5, "Lab network box");
label(s, "Lab network (internet)", 3.4, 1.6, 1.8, 0.7, { color: MUTED });
line(s, 2.9, 1.95, 0.5, 0);
label(s, "NAT", 2.9, 1.62, 0.5, 0.3, { fontSize: 12, color: MUTED });
// switch
line(s, 1.7, 2.4, 0, 0.5);
box(s, 0.85, 2.9, 1.7, 0.55, H.accent1, null, "Switch box");
label(s, "Gigabit switch", 0.85, 2.9, 1.7, 0.55, { color: C.background1, bold: true });
// bus to clients
line(s, 1.7, 3.45, 0, 0.3);
line(s, 1.3, 3.75, 3.2, 0);
[[0.5, 1.6, "N2L #1", "arm64 · online", "solid", H.dk2],
 [2.3, 1.4, "More N2Ls", "via Ansible", "dash", H.accent3],
 [3.9, 1.3, "Laptop", "control only", "solid", H.accent3]].forEach((b) => {
  line(s, b[0] + b[1] / 2, 3.75, 0, 0.25);
  box(s, b[0], 4.0, b[1], 0.8, C.background1, b[5], b[2] + " box", b[4]);
  label(s, [{ text: b[2], options: { bold: true, breakLine: true } }, { text: b[3] }], b[0], 4.0, b[1], 0.8);
});
bullets(s, [
  ["Own subnet ", "192.168.50.0/24, one switch"],
  ["H3+ provides ", "NAT and time (N2Ls have no clock battery)"],
  ["N2L link: ", "USB 2.0 Ethernet, ~300 Mbit/s"],
  ["Tests pass ", "on x86_64 and arm64"],
], { x: 5.6, y: 1.5, w: 3.9, h: 3.3, fontSize: 18 });
say(s, "Testbed",
`This is the testbed as it runs today.

At the top is the ODROID-H3+, an x86 board with four cores. It is the coordinator, and it also gives the other boards internet access through NAT and acts as their time server. The ARM boards, the ODROID-N2Ls, have no clock battery, so without it their clocks are wrong after every reboot, and that even broke HTTPS.

Everything sits on its own subnet behind one gigabit switch. The first N2L is online. It connects through a USB 2.0 Ethernet adapter, because USB 3.0 adapters are reported as unreliable on that board, and that caps it at about 300 megabits per second. The laptop only controls the runs; its port is 100 megabits, so it never takes part in measurements.

The test suite passes on both architectures, and an Ansible playbook is ready to bring up the remaining boards with one command.`);

// 6. Phase 1 throughput
s = content("Done so far", "Phase 1 · Communication",
  "gRPC reaches 86–90% of raw TCP on large messages, so the message layer is not the bottleneck");
s.addChart(pres.charts.BAR, [
  { name: "Raw TCP (iperf3)", labels: ["H3+ → N2L", "N2L → H3+"], values: [335.3, 293.9] },
  { name: "gRPC, 50 MB message", labels: ["H3+ → N2L", "N2L → H3+"], values: [287, 261] },
], Object.assign({}, chartText, {
  x: 0.5, y: 1.45, w: 5.4, h: 3.45, barDir: "col", barGapWidthPct: 60,
  chartColors: [H.accent5, H.accent1], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "0", valAxisMinVal: 0, valAxisMaxVal: 450, valAxisMajorUnit: 100,
  showLegend: true, legendPos: "b", valAxisTitle: "Mbit/s", showValAxisTitle: true,
  objectName: "Throughput chart",
}));
callout(s, "gRPC = 86% and 89% of raw", 2.0, 1.5, 2.6, 0.4);
bullets(s, [
  "USB 2.0 adapter caps the link at ~300 Mbit/s",
  "N2L sends ~8% slower than it receives",
  "50 MB moves in ~1.5 s each way",
], { x: 6.2, y: 1.5, w: 3.3, h: 3.3, fontSize: 18 });
cite(s, "Medians of 3 rounds (iperf3: 30 s single-stream TCP). gRPC: one-way upload/download, timed on the client.");
say(s, "Phase 1: throughput",
`Phase one asked a simple question: what does it cost to send a message from one board to another?

I wrote a small gRPC service with echo, upload and download calls, and sent messages from one kilobyte to fifty megabytes between the H3+ and the N2L. The grey bars are the raw network, measured with iperf3. The blue bars are gRPC with a fifty-megabyte message.

gRPC gets 86 to 89 percent of the raw link. So the software layer adds very little for big messages. The real limit is the USB 2.0 adapter on the N2L, at around 300 megabits per second, and the N2L is about 8 percent slower at sending than at receiving.`);

// 7. Phase 1 small messages
s = content("Done so far", "Phase 1 · Communication",
  "Small messages are limited by the CPU: a call costs 1.7 ms when the H3+ serves, 3.7 ms when an N2L serves");
s.addChart(pres.charts.BAR, [
  { name: "1 KB call", labels: ["H3+ is the server", "N2L is the server"], values: [1.7, 3.7] },
], Object.assign({}, chartText, {
  x: 0.5, y: 1.45, w: 5.0, h: 3.45, barDir: "col", barGapWidthPct: 80,
  chartColors: [H.accent1, H.accent2], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "0.0 \"ms\"", valAxisMinVal: 0, valAxisMaxVal: 4.5, valAxisMajorUnit: 1,
  showLegend: false, valAxisTitle: "ms per 1 KB call", showValAxisTitle: true,
  objectName: "Per-call cost chart",
}));
callout(s, "≈ 2× when an N2L serves", 1.0, 1.55, 2.3, 0.4);
bullets(s, [
  ["Model: ", "time ≈ 1.7 ms + 2 × size ÷ 285 Mbit/s, within 4% from 1 KB to 50 MB"],
  ["In a graph, ", "every N2L must serve, so each message costs ~2×"],
  ["Our vectors are 16 KB: ", "the number of rounds sets the cost"],
], { x: 5.8, y: 1.5, w: 3.7, h: 3.4, fontSize: 18 });
cite(s, "Echo model fitted for an N2L client (Appendix A). Same direction of data, only the serving board changes.");
say(s, "Phase 1: small messages",
`For small messages the picture is different, and this result matters later.

A one-kilobyte call takes about 1.7 milliseconds when the H3+ is the server, but about 3.7 milliseconds when an N2L is the server, whichever way the data goes. So small messages are limited by the CPU of the server, not by the network.

I fitted a simple model: a fixed cost of 1.7 milliseconds plus the size divided by the bandwidth. It predicts every measurement within 4 percent, from one kilobyte to fifty megabytes. It is in Appendix A.

Two consequences. First, in a decentralized graph every board is also a server, so every N2L pays that higher cost. Second, the vectors we exchange in optimization are only 16 kilobytes, so the fixed cost per message dominates, and the number of rounds, not the bandwidth, decides how long a run takes.`);

// 8. Problem
s = content("Done so far", "Phase 2 · Validation problem",
  "A ridge problem with a known exact optimum lets us check every distributed run against the true answer");
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 1.55, w: 5.0, h: 2.35, rectRadius: 0.08, objectName: "Equation box",
  fill: { color: TINT }, line: { color: H.accent1, width: 1 } });
s.addText([
  { text: "min  f(x) = ½‖Ax − b‖² + ½ xᵀWx", options: { fontSize: 22, breakLine: true } },
  { text: "W = diag(λ),  λ > 0", options: { fontSize: 16, color: MUTED, breakLine: true } },
  { text: " ", options: { fontSize: 10, breakLine: true } },
  { text: "Exact optimum, in closed form:", options: { fontSize: 16, color: MUTED, breakLine: true } },
  { text: "(AᵀA + W) x* = Aᵀb", options: { fontSize: 22, bold: true, color: NAVY } },
], { x: 0.75, y: 1.65, w: 4.5, h: 2.15, color: C.text1, valign: "middle", isTextBox: true });
s.addText("→ every run is scored by ‖x − x*‖ / ‖x*‖", { x: 0.5, y: 4.05, w: 5.0, h: 0.4, fontSize: 18,
  bold: true, color: BLUE, margin: 0, isTextBox: true });
s.addTable([
  [{ text: "A", options: { bold: true } }, "62 × 2000 gene expression (colon cancer)"],
  [{ text: "b", options: { bold: true } }, "labels ±1 (40 / 22)"],
  [{ text: "λ", options: { bold: true } }, "2000 weights, 0.84 to 3.72"],
  [{ text: "f*", options: { bold: true } }, "0.0212358796"],
], { x: 5.8, y: 1.55, w: 3.7, colW: [0.5, 3.2], fontSize: 16, color: C.text1, valign: "middle",
  border: { type: "solid", pt: 0.5, color: H.accent5 }, rowH: 0.55, objectName: "Problem table" });
cite(s, "Data: Alon et al. (1999). Problem and reference MATLAB ADMM: G. Ferro.");
say(s, "Phase 2: the validation problem",
`Phase two needs a problem where we know the right answer, so that every distributed run can be checked exactly.

Professor Ferro gave me a weighted ridge regression on the colon-cancer gene-expression data from Alon and colleagues: 62 patients, 2000 genes, labels plus or minus one. Because every weight lambda is positive, the problem is strongly convex and has exactly one minimizer, and that minimizer comes from a closed-form linear system.

I solved that system directly; the gradient at the solution is at machine precision. From then on, every distributed run is scored by its relative distance to this x-star.

I also ported his MATLAB ADMM to Python: it reaches ten to the minus eight in 37 iterations, and 22 with the faster dual step. Details are in Appendix B.`);

// 9. Method
s = content("Done so far", "Phase 2 · Method",
  "Star consensus ADMM: each node keeps its data private and sends one 16 KB vector per round");
box(s, 0.9, 1.5, 4.2, 0.75, H.dk2, null, "Coordinator box");
label(s, [{ text: "Coordinator", options: { bold: true, breakLine: true } }, { text: "sums wᵢ in fixed order → new z" }],
  0.9, 1.5, 4.2, 0.75, { color: C.background1 });
const nodeX = [0.5, 2.3, 4.1];
const nodeName = ["Node 1", "Node 2", "Node N"];
nodeX.forEach((x, i) => {
  const cx = x + 0.7;
  line(s, cx - 0.15, 2.25, 0, 1.2, { line: { color: H.accent1, width: 1.75, endArrowType: "triangle" } });
  line(s, cx + 0.15, 2.25, 0, 1.2, { line: { color: H.accent2, width: 1.75, beginArrowType: "triangle" } });
  box(s, x, 3.45, 1.4, 0.8, TINT, H.accent1, nodeName[i] + " box");
  label(s, [{ text: nodeName[i], options: { bold: true, breakLine: true } }, { text: "own rows Aᵢ, bᵢ" }], x, 3.45, 1.4, 0.8);
});
label(s, "…", 3.7, 3.45, 0.4, 0.8, { fontSize: 20 });
label(s, "z", 0.5, 2.6, 0.5, 0.4, { color: BLUE, bold: true, fontSize: 16 });
label(s, "wᵢ", 1.35, 2.6, 0.5, 0.4, { color: ORANGE, bold: true, fontSize: 16 });
s.addText("Raw data never leaves a node", { x: 0.5, y: 4.35, w: 5.0, h: 0.35, fontSize: 14, color: MUTED,
  align: "center", margin: 0, isTextBox: true });
s.addText([
  { text: "Each round", options: { bold: true, color: BLUE, breakLine: true } },
  { text: "Coordinator sends z", options: { bullet: { type: "number" }, breakLine: true } },
  { text: "Node: dual step, then local solve", options: { bullet: { type: "number" }, breakLine: true } },
  { text: "Node sends wᵢ = ρxᵢ + μᵢ", options: { bullet: { type: "number" }, breakLine: true } },
  { text: "Coordinator: new z from Σ wᵢ", options: { bullet: { type: "number" }, breakLine: true } },
  { text: "Woodbury: ", options: { bold: true } },
  { text: "mᵢ × mᵢ solve, not 2000 × 2000 (~40× faster)" },
], { x: 5.7, y: 1.5, w: 3.8, h: 3.3, fontSize: 17, color: C.text1, valign: "top", paraSpaceAfter: 8, isTextBox: true });
cite(s, "Consensus ADMM: Boyd et al. (2011), ch. 7. Derivation and code: src/edge_fl/distopt/consensus.py.");
say(s, "Phase 2: consensus ADMM",
`To distribute the problem, I split the 62 rows of the data across N nodes. Each node keeps its own rows private; only vectors travel.

This is consensus ADMM in the star form from Boyd's monograph. In each round the coordinator sends the current consensus vector z down to every node. Each node updates its dual variable, solves a small local problem that fits its own rows while staying close to z, and sends back one vector, w-i. The coordinator adds those up in a fixed order and solves for the new z. Both messages are 2000 numbers, so 16 kilobytes.

One trick makes the node step cheap: with the Woodbury identity, a node solves a system the size of its own rows, ten to thirty-one, instead of a 2000 by 2000 system. That is about forty times faster than the dense version, and it also removes an accuracy floor that the explicit inverse had.`);

// 10. Correctness
s = content("Done so far", "Phase 2 · Correctness",
  "The simulator is exact: it reproduces the reference bit for bit and reaches x* to 10⁻¹² for every N");
const stats = [
  ["Bit-identical", "N = 1 against the centralized reference, all 80 iterations"],
  ["2 × 10⁻¹²", "final error to x* for N = 2 to 6 nodes"],
  ["Same rounds", "on laptop, H3+ and N2L, for every N and split"],
];
stats.forEach((st, i) => {
  const x = 0.5 + i * 3.07;
  box(s, x, 1.55, 2.86, 2.2, TINT, null, "Stat card " + i);
  s.addText(st[0], { x: x + 0.1, y: 1.7, w: 2.66, h: 0.8, fontSize: 28, bold: true, color: NAVY,
    align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText(st[1], { x: x + 0.15, y: 2.55, w: 2.56, h: 1.1, fontSize: 16, color: C.text1,
    align: "center", valign: "top", margin: 0, isTextBox: true });
});
s.addText([
  { text: "Caveat: ", options: { bold: true, color: ORANGE } },
  { text: "laptop and H3+ iterates differ by up to 6 × 10⁻¹¹ (OpenBLAS picks kernels per CPU), so bit-identity is only required on the same machine" },
], { x: 0.5, y: 3.95, w: 9.0, h: 0.85, fontSize: 16, color: C.text1, valign: "top", margin: 0, isTextBox: true });
say(s, "Phase 2: correctness",
`Before measuring anything, I needed to be sure the distributed code is correct. Three numbers.

First: with one node, the distributed code gives exactly the same numbers as the centralized reference, bit for bit, over all eighty iterations. So the coordinator and node plumbing adds nothing.

Second: with two to six nodes it reaches the exact optimum with an error of about two times ten to the minus twelve.

Third: I ran the same script on the laptop, the H3+ and the N2L, and the number of rounds is identical on all three.

One caveat I found along the way: the laptop and the H3+ use the same NumPy, but their iterates differ in the eleventh digit, because the math library picks different routines for each processor. So "bit for bit" can only be required on the same machine. That is now a rule for the hardware runs.`);

// 11. rho sweep
s = content("Done so far", "Phase 2 · Tuning",
  "The best penalty ρ depends on N: ρ = 0.8 needs ~1200 rounds for two or more nodes, ρ ≈ 3 needs 200–500");
const rhos = ["0.8", "1.5", "3", "6", "10"];
s.addChart(pres.charts.LINE, [
  { name: "N = 1", labels: rhos, values: [39, 36, 62, 116, 187] },
  { name: "N = 2", labels: rhos, values: [1157, 591, 196, 289, 389] },
  { name: "N = 3", labels: rhos, values: [1285, 640, 276, 427, 625] },
  { name: "N = 6", labels: rhos, values: [1168, 493, 501, 805, 1138] },
], Object.assign({}, chartText, {
  x: 0.5, y: 1.45, w: 5.6, h: 3.45, chartColors: [H.accent3, H.accent1, H.dk2, H.accent2],
  lineSize: 2.5, lineDataSymbol: "circle", lineDataSymbolSize: 7,
  valAxisMinVal: 0, valAxisMaxVal: 1400, valAxisMajorUnit: 200,
  showLegend: true, legendPos: "b", valAxisTitle: "rounds to 10⁻⁸", showValAxisTitle: true,
  catAxisTitle: "penalty ρ", showCatAxisTitle: true, catAxisTitleColor: H.accent3, catAxisTitleFontSize: 14,
  objectName: "Rho sweep chart",
}));
callout(s, "ρ = 0.8: ~1200 rounds", 2.6, 1.5, 2.2, 0.4);
bullets(s, [
  ["U-shaped: ", "small ρ, nodes agree slowly; large ρ, tiny steps"],
  ["More nodes, more rounds: ", "best 36 → 196 → 276 → 493"],
  ["For the boards: ", "ρ ≈ 3 for N = 2–4, ρ ≈ 1.5 for N ≥ 6"],
], { x: 6.4, y: 1.5, w: 3.1, h: 3.4, fontSize: 17 });
cite(s, "Contiguous row split; rounds until ‖z − x*‖/‖x*‖ < 10⁻⁸ (max 3000). Shuffled split in the Phase 2 README.");
say(s, "Phase 2: choosing rho",
`This chart shows the one parameter that matters most: the penalty rho. On the horizontal axis is rho, and on the vertical axis the number of rounds needed to get within ten to the minus eight of the optimum. The grey line is one node; the others are two, three and six nodes.

For one node, the rho of 0.8 from the original script is close to the best. But as soon as there are two or more nodes, 0.8 needs around twelve hundred rounds, while a rho around three needs two to five hundred. The curve is U-shaped: if rho is too small, each node fits its own rows and the nodes take a long time to agree; if it is too large, everyone stays near z and each round makes very little progress.

More nodes also need more rounds, because each node sees fewer rows. For the hardware runs I'll pick rho per N: about three for two to four nodes, about 1.5 for six or more.`);

// 12. compute vs comm
s = content("Done so far", "Phase 2 · Cost per round",
  "Communication will dominate each round: an N2L node step takes 0.37 ms, the messages 2.6–4.6 ms");
s.addChart(pres.charts.BAR, [
  { name: "ms per round", labels: ["Node step, laptop", "Node step, H3+", "Node step, N2L", "Messages (estimate)"],
    values: [0.07, 0.094, 0.367, 3.6] },
], Object.assign({}, chartText, {
  x: 0.5, y: 1.45, w: 5.6, h: 3.45, barDir: "bar", barGapWidthPct: 50,
  chartColors: [H.accent1, H.accent1, H.accent1, H.accent2], showValue: true, dataLabelPosition: "outEnd",
  dataLabelFormatCode: "0.0#", valAxisMinVal: 0, valAxisMaxVal: 5, valAxisMajorUnit: 1,
  catAxisOrientation: "maxMin", showLegend: false, valAxisTitle: "ms per round", showValAxisTitle: true,
  objectName: "Cost per round chart",
}));
callout(s, "messaging ≈ 90% of a round", 3.2, 2.75, 2.6, 0.4);
bullets(s, [
  ["N2L is 3–4× slower ", "than the H3+: a natural straggler"],
  ["Rounds, not compute, ", "set the run time"],
  ["So ρ ", "is the main lever on total time"],
], { x: 6.4, y: 1.5, w: 3.1, h: 3.4, fontSize: 18 });
cite(s, "Node step: median of 1000 calls, 31-row slice (N = 2). Messages: Phase 1 model, 16 KB each way, range 2.6–4.6 ms.");
say(s, "Phase 2: cost per round",
`I also timed the node step on all three machines. For a node with 31 rows, it takes 70 microseconds on the laptop, 94 on the H3+, and 367 on the N2L. So the N2L is three to four times slower than the H3+. On a real network that makes it a natural straggler, which is useful for the resilience experiments.

But compare it with the orange bar. From the phase one model, the two messages of a round should cost between 2.6 and 4.6 milliseconds. Even on the slowest board, computing is about a tenth of a round; communication is about ninety percent.

So the run time on the boards will be decided by the number of rounds, which is why choosing rho well, as on the previous slide, matters more than making the node step faster.`);

// 13. direction change
pres.addSection({ title: "What comes next" });
s = content("What comes next", "New direction · meeting of 11 December",
  "After our December meeting, the goal moved from speed to resilience on graph topologies");
box(s, 0.5, 1.55, 3.9, 2.75, TINT, null, "Before card");
s.addText([
  { text: "Before", options: { bold: true, color: MUTED, breakLine: true } },
  { text: "Star FL with one coordinator", options: { bullet: true, breakLine: true } },
  { text: "Flower, deep learning (CNN, forecasting)", options: { bullet: true, breakLine: true } },
  { text: "Predict round time", options: { bullet: true } },
], { x: 0.7, y: 1.65, w: 3.5, h: 2.55, fontSize: 18, color: C.text1, valign: "top", paraSpaceAfter: 10, isTextBox: true });
s.addShape(pres.shapes.RIGHT_ARROW, { x: 4.6, y: 2.65, w: 0.8, h: 0.55, fill: { color: H.accent2 },
  line: { color: H.accent2 }, objectName: "Arrow" });
box(s, 5.6, 1.55, 3.9, 2.75, C.background1, H.dk2, "Now card");
s.addText([
  { text: "Now", options: { bold: true, color: NAVY, breakLine: true } },
  { text: "Graph-based: every node is client and server", options: { bullet: true, breakLine: true } },
  { text: "Resilience to faults, not speed-up", options: { bullet: true, breakLine: true } },
  { text: "Engineering problems, incl. a constrained one", options: { bullet: true } },
], { x: 5.8, y: 1.65, w: 3.5, h: 2.55, fontSize: 18, color: C.text1, valign: "top", paraSpaceAfter: 10, isTextBox: true });
s.addText([
  { text: "Kept: ", options: { bold: true, color: ORANGE } },
  { text: "the star still runs on the boards first, as the single-point-of-failure baseline" },
], { x: 0.5, y: 4.45, w: 9.0, h: 0.45, fontSize: 16, color: C.text1, margin: 0, valign: "middle", isTextBox: true });
say(s, "New direction",
`At our meeting on the eleventh of December, the direction of the project changed, and this slide shows how.

Before, the plan was classic federated learning: a star with one coordinator, the Flower framework, deep-learning models, and a model to predict how long a round takes.

Now, the end goal is graph-based optimization, where every node is both client and server and only talks to its neighbours. The question is resilience, not speed: the problems are small, and what matters is what happens when parts of the system fail. And the problems are engineering optimization problems, including a constrained one that Professor Ferro will provide.

One thing stays: the star version still runs on the boards first. It is the smallest real step onto the hardware, and it is the baseline for the resilience story, because with a coordinator, one failure stops everything.`);

// 14. timeline
s = content("What comes next", "Next steps",
  "Next: put the star on the boards, then go decentralized, then inject faults");
line(s, 0.7, 2.05, 8.6, 0, { line: { color: H.accent5, width: 2 } });
const steps = [
  ["Week of 14 Dec", "2.2 Star ADMM over gRPC on the boards\n\nAnsible for all boards", true],
  ["Week of 21 Dec", "2.3 Decentralized simulator: decentralized ADMM vs gradient tracking\n\nStart 2.4 peer-to-peer node", false],
  ["January", "Phase 3 fault-injection tools and first runs\n\nPhase 4 once the problem arrives", false],
  ["1–15 February", "Remaining experiments\n\nReport and handover", false],
];
steps.forEach((st, i) => {
  const x = 0.5 + i * 2.3, w = 2.15, cx = x + w / 2;
  s.addText(st[0], { x, y: 1.45, w, h: 0.4, fontSize: 16, bold: true, color: st[2] ? ORANGE : BLUE,
    align: "center", valign: "bottom", margin: 0, isTextBox: true });
  s.addShape(pres.shapes.OVAL, { x: cx - 0.13, y: 1.92, w: 0.26, h: 0.26, objectName: "Milestone " + i,
    fill: { color: st[2] ? H.accent2 : H.dk2 }, line: { color: C.background1, width: 1.5 } });
  s.addText(st[1], { x, y: 2.35, w, h: 2.2, fontSize: 15, color: C.text1, align: "center",
    valign: "top", margin: 2, isTextBox: true });
});
cite(s, "Decentralized ADMM: Shi et al. (2014). Gradient tracking: Nedić et al. (2017).");
say(s, "Next steps",
`Here is the plan from now to February.

Next week, step 2.2: the star ADMM I just showed you runs over gRPC on the real boards, with the H3+ as coordinator and the N2Ls as workers. It is done when each node's numbers match the simulator bit for bit on the same machine, and within ten to the minus ten across machines. In parallel I'm running the Ansible playbook so all the lab boards come up with one command.

The week after, step 2.3: a decentralized simulator with no coordinator at all. I'll implement decentralized ADMM, following Shi and colleagues, and compare it with gradient tracking, following Nedić and colleagues, on rings, grids, complete graphs and random graphs. Then 2.4 turns that into a real peer-to-peer node on the boards.

January, which is lighter because of exams, is for the fault-injection tools and the first resilience runs, and phase four once the constrained problem arrives. The first half of February is for the remaining experiments, the report and the handover.`);

// 15. Phase 3 design
s = content("What comes next", "Phase 3 · Experiment design",
  "Phase 3 will test five fault types on four topologies and measure whether, how well and how fast the system recovers");
const hdr = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: H.dk2 } } });
s.addTable([
  [hdr("Fault"), hdr("How it is injected")],
  ["Node crash, rejoin", "stop and restart a node"],
  ["Link failure", "firewall rule on one link"],
  ["Delay, packet loss", "Linux tc netem, per link"],
  ["Stragglers", "slow N2L next to fast H3+"],
  ["Topology change", "new neighbour lists mid-run"],
], { x: 0.5, y: 1.55, w: 5.4, colW: [2.2, 3.2], fontSize: 16, color: C.text1, valign: "middle",
  border: { type: "solid", pt: 0.5, color: H.accent5 }, rowH: 0.5, objectName: "Fault table" });
s.addText([
  { text: "Topologies", options: { bold: true, color: BLUE, breakLine: true } },
  { text: "star · ring · grid · complete", options: { breakLine: true } },
  { text: "Metrics", options: { bold: true, color: BLUE, breakLine: true } },
  { text: "still converges? how close to x*? how fast does it recover?", options: { breakLine: true } },
  { text: "Expectation", options: { bold: true, color: ORANGE, breakLine: true } },
  { text: "star stops when its coordinator fails; graphs should degrade gracefully" },
], { x: 6.2, y: 1.5, w: 3.3, h: 3.4, fontSize: 16, color: C.text1, valign: "top", paraSpaceAfter: 6, isTextBox: true });
say(s, "Phase 3 design",
`This is the core of the project: the resilience experiments.

On the left are the five kinds of fault I plan to inject on the real boards. Crash a node and bring it back. Cut a single link with a firewall rule. Add delay or packet loss on a link with Linux tc netem. Use the slow N2Ls next to the fast H3+ as natural stragglers. And change the topology in the middle of a run.

Each fault runs on four topologies: the star with its coordinator, a ring, a grid, and a complete graph. For each run I measure three things: does it still converge, how close does it get to the exact optimum, and how quickly does it recover after the fault.

My expectation is that the star stops completely when its coordinator fails, while the graphs slow down but keep going. Phase three is there to measure how true that is, and by how much.`);

// 16. Open questions
s = content("What comes next", "Discussion",
  "Five decisions from you would unblock the next phases");
const qs = [
  "Decentralized ADMM, gradient tracking, or both compared?",
  "Synchronous rounds first, asynchronous later: fine?",
  "Which failures matter most to you?",
  "Constrained problem: when, what size, with a reference solution?",
  "For 6 CFU: is resilience on ridge enough, with Phase 4 as an extension?",
];
qs.forEach((q, i) => {
  const y = 1.5 + i * 0.66;
  s.addShape(pres.shapes.OVAL, { x: 0.6, y: y + 0.04, w: 0.46, h: 0.46, fill: { color: H.dk2 },
    line: { color: H.dk2 }, objectName: "Number " + (i + 1) });
  s.addText(String(i + 1), { x: 0.6, y: y + 0.04, w: 0.46, h: 0.46, fontSize: 16, bold: true,
    color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true });
  s.addText(q, { x: 1.3, y, w: 8.2, h: 0.55, fontSize: 19, color: C.text1, valign: "middle",
    margin: 0, isTextBox: true });
});
say(s, "Open questions",
`Before I close, there are five decisions where I need your input, because they shape the next phases.

One: for the decentralized algorithm, do you prefer decentralized ADMM, gradient tracking, or a comparison of both?
Two: is it fine to start with synchronous rounds and move to asynchronous ones later?
Three: of the failures on the previous slide, which matter most to you?
Four: for the constrained problem, when can I expect it, how big is it, and does it come with a reference solution?
And five: for the six credits, is resilience on the ridge problem enough, with the constrained problem as an extension, or is the constrained problem required?`);

// 17. Conclusions
pres.addSection({ title: "Conclusions" });
s = pres.addSlide({ masterName: "CLOSING_DARK", sectionTitle: "Conclusions" });
s.addText("Conclusions", { placeholder: "title" });
const concl = [
  ["The testbed works: ", "gRPC reaches 86–90% of raw TCP; a small message costs ~1.7 ms"],
  ["Distributed ADMM is validated: ", "exact to 10⁻¹², identical rounds on x86 and ARM"],
  ["Rounds, not compute, set the cost: ", "messaging ≈ 90% of a round; tune ρ per N"],
  ["Next: ", "star on the boards (Dec) → decentralized graphs → fault injection (Jan) → write-up (Feb)"],
];
const runs = [];
concl.forEach((c, i) => {
  runs.push({ text: `${i + 1}.  ${c[0]}`, options: { bold: true } });
  runs.push({ text: c[1], options: { breakLine: i < concl.length - 1 } });
});
s.addText(runs, { x: 0.5, y: 0.95, w: 9.0, h: 3.6, fontSize: 20, color: C.background1, valign: "top",
  paraSpaceAfter: 16, isTextBox: true });
s.addText("Code, results and logs: github.com/Abubakar17/edge-fl-testbed  ·  Questions and feedback welcome",
  { x: 0.5, y: 4.85, w: 9.0, h: 0.35, fontSize: 14, color: C.accent4, margin: 0, isTextBox: true });
say(s, "Conclusions",
`To sum up, four points.

One: the testbed works. gRPC between the boards reaches 86 to 90 percent of the raw link, and a small message costs about 1.7 milliseconds.

Two: the distributed ADMM is validated. It reaches the exact optimum to ten to the minus twelve and behaves identically on x86 and ARM.

Three: on the boards, rounds, not computation, will set the cost, so rho has to be tuned for each number of nodes.

And four: next comes the star on the boards this month, then decentralized graphs, fault injection in January, and the write-up in February.

All the code, results and logs are in the repository. Thank you, and I'd welcome your questions and feedback.`);

// 18. References
s = content("Conclusions", "Sources cited on the slides", "References");
const refs = [
  "Alon, U., Barkai, N., Notterman, D. A., Gish, K., Ybarra, S., Mack, D., & Levine, A. J. (1999). Broad patterns of gene expression revealed by clustering analysis of tumor and normal colon tissues probed by oligonucleotide arrays. PNAS, 96(12), 6745–6750.",
  "Boyd, S., Parikh, N., Chu, E., Peleato, B., & Eckstein, J. (2011). Distributed optimization and statistical learning via the alternating direction method of multipliers. Foundations and Trends in Machine Learning, 3(1), 1–122.",
  "McMahan, B., Moore, E., Ramage, D., Hampson, S., & Agüera y Arcas, B. (2017). Communication-efficient learning of deep networks from decentralized data. AISTATS, PMLR 54, 1273–1282.",
  "Nedić, A., Olshevsky, A., & Shi, W. (2017). Achieving geometric convergence for distributed optimization over time-varying graphs. SIAM Journal on Optimization, 27(4), 2597–2633.",
  "Shi, W., Ling, Q., Yuan, K., Wu, G., & Yin, W. (2014). On the linear convergence of the ADMM in decentralized consensus optimization. IEEE Transactions on Signal Processing, 62(7), 1750–1761.",
];
s.addText(refs.map((r, i) => ({ text: r, options: { breakLine: i < refs.length - 1 } })),
  { x: 0.5, y: 1.15, w: 9.0, h: 3.9, fontSize: 13, color: C.text1, valign: "top", paraSpaceAfter: 9,
    margin: 0, isTextBox: true });
say(s, "References", `(No need to present this slide. It lists the sources cited on the slides.)`);

// ---------- Appendix ----------
pres.addSection({ title: "Appendix" });
const appHdr = (t) => ({ text: t, options: { bold: true, color: C.background1, fill: { color: H.dk2 } } });
const tblOpts = (y, colW) => ({ x: 0.5, y, w: colW.reduce((a, b) => a + b, 0), colW, fontSize: 15,
  color: C.text1, valign: "middle", align: "center", border: { type: "solid", pt: 0.5, color: H.accent5 }, rowH: 0.45 });

s = content("Appendix", "Appendix A · Phase 1 model",
  "A two-parameter model predicts every echo call within 4%, from 1 KB to 50 MB");
s.addTable([
  [appHdr("Echo, N2L client"), appHdr("1 KB"), appHdr("4 MB"), appHdr("50 MB")],
  ["Measured", "1.82 ms", "237 ms", "2.97 s"],
  ["Model: 1.7 ms + 2 × size ÷ 285 Mbit/s", "1.76 ms", "237 ms", "2.94 s"],
], Object.assign(tblOpts(1.6, [4.2, 1.6, 1.6, 1.6]), { objectName: "Model table" }));
bullets(s, [
  ["Fixed cost ", "≈ 1.7 ms per call (CPU, H3+ serving)"],
  ["Bandwidth ", "≈ 285 Mbit/s (USB 2.0 adapter)"],
  ["4 MB model in FL: ", "≈ 245 ms of communication per round"],
], { x: 0.5, y: 3.15, w: 9.0, h: 1.7, fontSize: 18 });
say(s, "Appendix A", `(Backup for questions about the Phase 1 model: measured echo times against the two-parameter model.)`);

s = content("Appendix", "Appendix B · Reference ADMM (step 2.0)",
  "The ported reference ADMM reaches 10⁻⁸ in 37 iterations, or 22 with the ×1.618 dual step");
s.addTable([
  [appHdr("ρ = 0.8"), appHdr("Plain ADMM"), appHdr("Dual step × 1.618")],
  ["Gap after 10 iterations", "1.4 %", "0.012 %"],
  ["First iteration with error < 10⁻⁸", "37", "22"],
  ["Final error (80 iterations)", "9.9 × 10⁻¹¹", "9.9 × 10⁻¹¹"],
  ["Time for 80 iterations (laptop)", "0.5 s", "0.6 s"],
], Object.assign(tblOpts(1.6, [4.0, 2.5, 2.5]), { objectName: "Reference table" }));
s.addText("The 10⁻¹⁰ floor comes from the explicit inverse kept to mirror the MATLAB code; Woodbury (2.1) removes it.",
  { x: 0.5, y: 4.15, w: 9.0, h: 0.6, fontSize: 16, color: C.text1, margin: 0, valign: "top", isTextBox: true });
say(s, "Appendix B", `(Backup for questions about the reference implementation and the match with the MATLAB code. The exact comparison still needs the MATLAB objective values.)`);

s = content("Appendix", "Appendix C · Board timings (step 2.1)",
  "Per node step, the N2L is 3–4× slower than the H3+, and the H3+ 1.3–1.7× slower than the laptop");
s.addTable([
  [appHdr("Woodbury node step (median)"), appHdr("Laptop"), appHdr("H3+"), appHdr("N2L")],
  ["10–11 rows (N = 6)", "41–43 µs", "59–62 µs", "183–192 µs"],
  ["20–21 rows (N = 3)", "45–61 µs", "74–77 µs", "258–270 µs"],
  ["31 rows (N = 2)", "70 µs", "94 µs", "367 µs"],
  ["62 rows (N = 1)", "102 µs", "173 µs", "855 µs"],
  ["Coordinator sum, N = 1 to 6", "6–11 µs", "10–18 µs", "32–58 µs"],
], Object.assign(tblOpts(1.6, [3.6, 1.8, 1.8, 1.8]), { objectName: "Timing table" }));
cite(s, "Median of 1000 calls after 100 warm-up calls; NumPy 2.4.6 + OpenBLAS on every machine.");
say(s, "Appendix C", `(Backup for questions about compute timings on each board.)`);

// ---------- Write ----------
(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  await pres.writeFile({ fileName: DECK });
  await applyTheme(DECK, THEME);
  const md = ["# Speaker script: progress report, December 2026", "",
    "The same text is in the speaker notes of each slide (PowerPoint: View → Notes, or Presenter View).",
    "Target: about 15 minutes at a calm pace, slides 1 to 17. Slides 18 onward are for questions.", ""];
  notes.forEach(([t, txt], i) => { md.push(`## Slide ${i + 1}: ${t}`, "", txt, ""); });
  fs.writeFileSync(SCRIPT, md.join("\n"), "utf8");
  console.log("wrote", DECK, "and", SCRIPT);
})();
