"use strict";
/* Minimal assertion tests for the quantum core — run: node test/engine.test.js */
const e = require("../src/quantum/engine");
let pass = 0, fail = 0;
function ok(c, m) { if (c) { pass++; } else { fail++; console.error("  ✗ " + m); } }
function approx(a, b, t) { return Math.abs(a - b) <= (t || 1e-9); }

// normalization: probabilities always sum to 1
["super", "bell", "ghz", "grover"].forEach((name) => {
  const r = e.build(e.spec(name));
  const p = r.probs();
  let sum = 0; for (let i = 0; i < p.length; i++) sum += p[i];
  ok(approx(sum, 1, 1e-9), name + " normalized (sum=" + sum + ")");
});

// Bell: exactly 50/50 on 00 and 11, zero on 01/10
(() => {
  const r = e.build(e.spec("bell")); const p = r.probs();
  ok(approx(p[0], 0.5), "bell P(00)=0.5");
  ok(approx(p[3], 0.5), "bell P(11)=0.5");
  ok(approx(p[1], 0) && approx(p[2], 0), "bell P(01)=P(10)=0");
})();

// GHZ: 000 and 111 only
(() => {
  const r = e.build(e.spec("ghz")); const p = r.probs();
  ok(approx(p[0], 0.5) && approx(p[7], 0.5), "ghz 000/111 = 0.5 each");
})();

// Grover: |101> (index 5) amplified well above uniform 1/8
(() => {
  const r = e.build(e.spec("grover")); const p = r.probs();
  ok(p[5] > 0.75, "grover amplifies |101> to " + (p[5] * 100).toFixed(1) + "%");
})();

// H is its own inverse: H then H returns to |0>
(() => {
  const r = new e.QReg(1); r.h(0).h(0);
  ok(approx(r.probs()[0], 1), "H·H = identity");
})();

// X flips |0> -> |1>
(() => {
  const r = new e.QReg(1); r.x(0);
  ok(approx(r.probs()[1], 1), "X|0> = |1>");
})();

// measurement sampling lands near the exact distribution
(() => {
  const res = e.simulate("bell", 20000);
  const f00 = (res.counts["00"] || 0) / 20000;
  ok(approx(f00, 0.5, 0.03), "bell sampling ~0.5 (" + f00.toFixed(3) + ")");
  ok(!res.counts["01"] && !res.counts["10"], "bell never samples 01/10");
})();

// QASM export shape
(() => {
  const q = e.toQASM(e.spec("bell"));
  ok(/OPENQASM 3.0/.test(q) && /h q\[0\]/.test(q) && /cx q\[0\], q\[1\]/.test(q) && /measure q/.test(q), "bell QASM export");
})();

// fair draw: every entry wins roughly equally over many trials
(() => {
  const entries = ["a", "b", "c", "d", "e"];
  const wins = {}; const N = 20000;
  for (let i = 0; i < N; i++) { const w = e.draw(entries).winner; wins[w] = (wins[w] || 0) + 1; }
  const exp = N / entries.length;
  const okFair = entries.every((x) => Math.abs((wins[x] || 0) - exp) < exp * 0.12);
  ok(okFair, "draw is fair: " + JSON.stringify(wins));
})();

// seed: well-formed 256-bit hex
(() => {
  const s = e.seed(256);
  ok(/^0x[0-9a-f]{64}$/.test(s), "seed is 256-bit hex (" + s.slice(0, 12) + "…)");
})();

console.log(`\n  ${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
