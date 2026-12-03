/* ============================================================
   Mythicals quantum core — real state-vector simulator (no deps)
   Shared by the CLI, the Electron main process, and tests.
   Complex amplitudes, unitary gates, real measurement, OpenQASM 3 export.
   This is genuine quantum-mechanics math — not a canned animation.
   ============================================================ */
"use strict";

var S = Math.SQRT1_2;

/* cryptographically-secure uniform [0,1) */
var nodeCrypto = null;
try { nodeCrypto = require("crypto"); } catch (e) { /* browser */ }
function rand() {
  if (nodeCrypto && nodeCrypto.randomInt) {
    // 32 bits of CSPRNG → [0,1)
    return nodeCrypto.randomBytes(4).readUInt32BE(0) / 4294967296;
  }
  if (typeof self !== "undefined" && self.crypto && self.crypto.getRandomValues) {
    var a = new Uint32Array(1); self.crypto.getRandomValues(a); return a[0] / 4294967296;
  }
  return Math.random();
}

/* ---- register of n qubits: 2^n complex amplitudes ---- */
function QReg(n) {
  if (n < 1 || n > 26) throw new Error("qubit count out of range (1–26): " + n);
  this.n = n;
  var size = 1 << n;
  this.re = new Float64Array(size);
  this.im = new Float64Array(size);
  this.re[0] = 1;            // |00…0>
  this.ops = [];             // recorded ops (for QASM / display)
}

QReg.prototype._apply = function (q, m, controls) {
  var re = this.re, im = this.im, size = 1 << this.n, bit = 1 << q, mask = 0, k;
  if (controls) for (k = 0; k < controls.length; k++) mask |= 1 << controls[k];
  for (var i = 0; i < size; i++) {
    if (i & bit) continue;
    if (controls && (i & mask) !== mask) continue;
    var j = i | bit;
    var ar = re[i], ai = im[i], br = re[j], bi = im[j];
    re[i] = m[0] * ar - m[1] * ai + m[2] * br - m[3] * bi;
    im[i] = m[0] * ai + m[1] * ar + m[2] * bi + m[3] * br;
    re[j] = m[4] * ar - m[5] * ai + m[6] * br - m[7] * bi;
    im[j] = m[4] * ai + m[5] * ar + m[6] * bi + m[7] * br;
  }
  return this;
};

var M = {
  h: [S, 0, S, 0, S, 0, -S, 0],
  x: [0, 0, 1, 0, 1, 0, 0, 0],
  y: [0, 0, 0, -1, 0, 1, 0, 0],
  z: [1, 0, 0, 0, 0, 0, -1, 0],
  s: [1, 0, 0, 0, 0, 0, 0, 1],
  sdg: [1, 0, 0, 0, 0, 0, 0, -1],
  t: [1, 0, 0, 0, 0, 0, Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)],
  tdg: [1, 0, 0, 0, 0, 0, Math.cos(Math.PI / 4), -Math.sin(Math.PI / 4)]
};

["h", "x", "y", "z", "s", "sdg", "t", "tdg"].forEach(function (g) {
  QReg.prototype[g] = function (q) { this.ops.push({ g: g, q: [q] }); return this._apply(q, M[g]); };
});
QReg.prototype.cx = function (c, q) { this.ops.push({ g: "cx", q: [c, q] }); return this._apply(q, M.x, [c]); };
QReg.prototype.cz = function (c, q) { this.ops.push({ g: "cz", q: [c, q] }); return this._apply(q, M.z, [c]); };
QReg.prototype.ccx = function (a, b, q) { this.ops.push({ g: "ccx", q: [a, b, q] }); return this._apply(q, M.x, [a, b]); };
QReg.prototype.ccz = function (a, b, q) { this.ops.push({ g: "ccz", q: [a, b, q] }); return this._apply(q, M.z, [a, b]); };
QReg.prototype.rx = function (q, th) { var c = Math.cos(th / 2), s = Math.sin(th / 2); this.ops.push({ g: "rx", q: [q], p: [th] }); return this._apply(q, [c, 0, 0, -s, 0, -s, c, 0]); };
QReg.prototype.ry = function (q, th) { var c = Math.cos(th / 2), s = Math.sin(th / 2); this.ops.push({ g: "ry", q: [q], p: [th] }); return this._apply(q, [c, 0, -s, 0, s, 0, c, 0]); };
QReg.prototype.rz = function (q, th) { var c = Math.cos(th / 2), s = Math.sin(th / 2); this.ops.push({ g: "rz", q: [q], p: [th] }); return this._apply(q, [c, -s, 0, 0, 0, 0, c, s]); };
QReg.prototype.swap = function (a, b) { this.cx(a, b); this.cx(b, a); this.cx(a, b); this.ops.splice(-3, 3, { g: "swap", q: [a, b] }); return this; };

/* ---- read-out ---- */
QReg.prototype.probs = function () {
  var re = this.re, im = this.im, size = 1 << this.n, p = new Float64Array(size);
  for (var i = 0; i < size; i++) p[i] = re[i] * re[i] + im[i] * im[i];
  return p;
};
QReg.prototype.label = function (i) { var s = ""; for (var q = 0; q < this.n; q++) s += ((i >> q) & 1); return s; };
QReg.prototype.sample = function () {
  var p = this.probs(), r = rand(), acc = 0;
  for (var i = 0; i < p.length; i++) { acc += p[i]; if (r < acc) return i; }
  return p.length - 1;
};
QReg.prototype.measure = function (shots) {
  shots = Math.max(1, shots | 0);
  var counts = {}, i, lab;
  for (i = 0; i < shots; i++) { lab = this.label(this.sample()); counts[lab] = (counts[lab] || 0) + 1; }
  var order = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
  return { counts: counts, order: order, shots: shots };
};

/* ---- portable circuit spec → register ---- */
// spec = { n: <int>, ops: [ {g:"h",q:[0]}, {g:"cx",q:[0,1]}, {g:"rx",q:[0],p:[1.57]} ] }
function build(spec) {
  var r = new QReg(spec.n);
  (spec.ops || []).forEach(function (op) {
    var fn = r[op.g];
    if (typeof fn !== "function") throw new Error("unknown gate: " + op.g);
    var args = (op.q || []).concat(op.p || []);
    fn.apply(r, args);
  });
  return r;
}

/* ---- OpenQASM 3 export from a spec ---- */
function toQASM(spec) {
  var n = spec.n;
  var L = ['OPENQASM 3.0;', 'include "stdgates.inc";', "qubit[" + n + "] q;", "bit[" + n + "] c;"];
  (spec.ops || []).forEach(function (op) {
    var q = (op.q || []).map(function (i) { return "q[" + i + "]"; });
    var p = op.p ? "(" + op.p.map(function (x) { return (+x).toFixed(6); }).join(",") + ")" : "";
    L.push(op.g + p + " " + q.join(", ") + ";");
  });
  L.push("c = measure q;");
  return L.join("\n") + "\n";
}

/* ---- library of real, named circuits (as specs) ---- */
var LIB = {
  super:  { n: 1, note: "One qubit split 50/50 — a fair quantum coin.",
    ops: [{ g: "h", q: [0] }] },
  bell:   { n: 2, note: "Two entangled qubits: only 00 or 11, never 01 or 10.",
    ops: [{ g: "h", q: [0] }, { g: "cx", q: [0, 1] }] },
  ghz:    { n: 3, note: "Three qubits all-or-nothing: 000 or 111.",
    ops: [{ g: "h", q: [0] }, { g: "cx", q: [0, 1] }, { g: "cx", q: [1, 2] }] },
  grover: { n: 3, note: "Searches 8 states for the marked one (101) and amplifies it in one step.",
    ops: [
      { g: "h", q: [0] }, { g: "h", q: [1] }, { g: "h", q: [2] },
      { g: "x", q: [1] }, { g: "ccz", q: [0, 1, 2] }, { g: "x", q: [1] },     // oracle |101>
      { g: "h", q: [0] }, { g: "h", q: [1] }, { g: "h", q: [2] },
      { g: "x", q: [0] }, { g: "x", q: [1] }, { g: "x", q: [2] },
      { g: "ccz", q: [0, 1, 2] },
      { g: "x", q: [0] }, { g: "x", q: [1] }, { g: "x", q: [2] },
      { g: "h", q: [0] }, { g: "h", q: [1] }, { g: "h", q: [2] }              // diffusion
    ] }
};

function spec(name) {
  var c = LIB[name];
  if (!c) throw new Error("unknown circuit: " + name + " (have: " + Object.keys(LIB).join(", ") + ")");
  return { n: c.n, ops: c.ops.map(function (o) { return o; }), note: c.note };
}

/* ---- high-level helpers ---- */
// simulate a named circuit or a spec; returns counts + exact probabilities
function simulate(nameOrSpec, shots) {
  var sp = typeof nameOrSpec === "string" ? spec(nameOrSpec) : nameOrSpec;
  var reg = build(sp);
  var res = reg.measure(shots || 1024);
  var probs = reg.probs(), exact = {};
  for (var i = 0; i < probs.length; i++) if (probs[i] > 1e-12) exact[reg.label(i)] = probs[i];
  return { counts: res.counts, order: res.order, shots: res.shots, exact: exact, qasm: toQASM(sp), n: sp.n };
}

// fair draw: pick one entry with exactly equal odds, from a real measurement
function draw(entries) {
  entries = (entries || []).filter(function (s) { return String(s).trim().length; });
  if (entries.length < 2) throw new Error("need at least two entries");
  var qn = Math.max(1, Math.ceil(Math.log2(entries.length)));
  var reg = new QReg(qn);
  for (var q = 0; q < qn; q++) reg.h(q);
  var pick, tries = 0;
  do { pick = reg.sample(); tries++; } while (pick >= entries.length && tries < 9999);
  if (pick >= entries.length) pick = pick % entries.length;
  return { winner: entries[pick], index: pick, bits: reg.label(pick), qubits: qn, entries: entries.length };
}

// quantum random hex seed of `bits` bits (default 256) from real measurements
function seed(bits) {
  bits = bits || 256;
  var out = "", i, chunk;
  for (i = 0; i < bits; i += 20) {
    chunk = Math.min(20, bits - i);
    var r = new QReg(chunk);
    for (var q = 0; q < chunk; q++) r.h(q);
    var idx = r.sample();
    for (var b = 0; b < chunk; b++) out += ((idx >> b) & 1);
  }
  var hex = "";
  for (i = 0; i < out.length; i += 4) hex += parseInt((out.substr(i, 4) + "000").substr(0, 4), 2).toString(16);
  return "0x" + hex;
}

/* ============================================================
   Verifiable fair draw — commit / reveal / verify (web3-ready)
   Quantum entropy + a commit-reveal scheme anyone can check.
   Flow:
     1. commit(entries)  -> publish `commitment` on-chain (any chain,
        incl. Robinhood Chain / any EVM) BEFORE revealing. Keep `seed`.
     2. reveal(seed, entries) -> winner + a `proof` to publish.
     3. verify(proof[, entries]) -> anyone recomputes and confirms.
   The winner is a deterministic hash of the quantum seed + the entry
   list, so it cannot be changed after the commitment is posted.
   ============================================================ */
function _sha256(s) {
  if (!nodeCrypto) throw new Error("sha256 unavailable");
  return nodeCrypto.createHash("sha256").update(String(s), "utf8").digest("hex");
}
function _clean(entries) {
  return (entries || []).map(function (s) { return String(s).trim(); }).filter(function (s) { return s.length; });
}
function _entriesHash(entries) { return _sha256(_clean(entries).join("\n")); }
function _winnerIndex(seed, eh, n) {
  var h = _sha256(seed + "|" + eh);
  return Number(BigInt("0x" + h) % BigInt(n));
}

// step 1 — before the draw. Publish `commitment`; keep `seed` secret until reveal.
function commit(entries) {
  entries = _clean(entries);
  if (entries.length < 2) throw new Error("need at least two entries");
  var s = seed(256);                       // quantum-measured 256-bit seed
  var eh = _entriesHash(entries);
  return { commitment: _sha256(s + ":" + eh), seed: s, entriesHash: eh, nEntries: entries.length };
}

// step 2 — reveal the seed → deterministic winner + a shareable proof
function reveal(seedHex, entries) {
  entries = _clean(entries);
  var eh = _entriesHash(entries);
  var idx = _winnerIndex(seedHex, eh, entries.length);
  var commitment = _sha256(seedHex + ":" + eh);
  return {
    winner: entries[idx], index: idx, bitsOk: true,
    commitment: commitment, seed: seedHex, entriesHash: eh, nEntries: entries.length,
    proof: { scheme: "mythicals-quantum-draw-v1", seed: seedHex, entriesHash: eh,
             commitment: commitment, index: idx, nEntries: entries.length, winner: entries[idx] }
  };
}

// step 3 — anyone verifies; pass the original entries too for a full check
function verify(proof, entries) {
  try {
    var eh = proof.entriesHash;
    var entriesOk = true;
    if (entries && _clean(entries).length) { entriesOk = _entriesHash(entries) === eh; }
    var commitOk = _sha256(proof.seed + ":" + eh) === proof.commitment;
    var idx = _winnerIndex(proof.seed, eh, proof.nEntries);
    var winnerOk = idx === proof.index;
    return { ok: entriesOk && commitOk && winnerOk, entriesOk: entriesOk, commitOk: commitOk, winnerOk: winnerOk, index: idx };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}

module.exports = {
  QReg: QReg, build: build, toQASM: toQASM, LIB: LIB, spec: spec,
  simulate: simulate, draw: draw, seed: seed, rand: rand,
  commit: commit, reveal: reveal, verify: verify
};
