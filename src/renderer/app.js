"use strict";
/* Mythicals quantum workbench — renderer.
   Every number here comes from the real engine in the main process
   via window.mythicals.quantum.*  (no mock data). */

const Q = window.mythicals && window.mythicals.quantum;
const view = document.getElementById("view");
const nav = document.getElementById("nav");
const recentEl = document.getElementById("recent");
const bkName = document.getElementById("bk-name");
const bkDot = document.getElementById("bk-dot");

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
let cfg = { backends: [{ kind: "local", name: "Local simulator" }], active: 0 };
let recent = [];
try { recent = JSON.parse(localStorage.getItem("mx.recent") || "[]"); } catch (e) {}

const CIRC_NOTE = {
  super: "One qubit split 50/50 — a fair quantum coin.",
  bell: "Two entangled qubits: only 00 or 11, never 01 or 10.",
  ghz: "Three qubits all-or-nothing: 000 or 111.",
  grover: "Searches 8 states for the marked one (101) and amplifies it in one step."
};
const CIRC_GATES = {
  super: "H q0",
  bell: "H q0 · CX q0→q1",
  ghz: "H q0 · CX q0→q1 · CX q1→q2",
  grover: "H×3 · oracle |101⟩ · diffusion"
};

/* ---------- helpers ---------- */
function activeBackend() {
  const i = Math.min(Math.max(0, cfg.active || 0), (cfg.backends || []).length - 1);
  return (cfg.backends || [])[i] || { kind: "local", name: "Local simulator" };
}
function syncBackendFoot() {
  const b = activeBackend();
  bkName.textContent = b.name || (b.kind === "local" ? "Local simulator" : b.url || "backend");
  bkDot.classList.toggle("remote", b.kind !== "local");
}
function pushRecent(entry) {
  recent.unshift(entry); recent = recent.slice(0, 12);
  try { localStorage.setItem("mx.recent", JSON.stringify(recent)); } catch (e) {}
  renderRecent();
}
function renderRecent() {
  if (!recent.length) { recentEl.innerHTML = '<p class="empty">No runs yet.</p>'; return; }
  recentEl.innerHTML = recent.map((r) =>
    `<div class="r"><b>${esc(r.title)}</b><small>${esc(r.meta)}</small></div>`).join("");
}
function histHTML(counts, shots, exact) {
  const keys = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  if (!keys.length) return '<p class="muted">No counts returned.</p>';
  const max = Math.max.apply(null, keys.map((k) => counts[k]));
  return keys.map((k) => {
    const c = counts[k], pct = (c / shots * 100);
    const ex = exact && exact[k] != null ? `<small>exact ${(exact[k] * 100).toFixed(1)}%</small>` : "";
    return `<div class="bar"><span class="lb">|${esc(k)}⟩</span>` +
      `<span class="tr"><span class="fl" style="width:${(c / max * 100).toFixed(1)}%"></span></span>` +
      `<span class="ctv">${c} <small>${pct.toFixed(1)}%</small>${ex}</span></div>`;
  }).join("");
}
function copyBtnWire(el) {
  el.querySelectorAll("[data-copy]").forEach((b) => {
    b.addEventListener("click", () => {
      navigator.clipboard && navigator.clipboard.writeText(b.getAttribute("data-copy"));
      const t = b.textContent; b.textContent = "Copied"; setTimeout(() => (b.textContent = t), 1400);
    });
  });
}

/* ---------- views ---------- */
const views = {};

views.lab = function () {
  view.innerHTML = `
    <div class="vhead"><p class="vk">Run it for real</p><h1 class="vh">Lab</h1>
      <p class="vsub">Pick a circuit and run it on the active backend. Counts are measured, not pre-recorded — run it twice and the numbers change.</p></div>
    <div class="grid2">
      <div class="card">
        <p class="ck">Circuit</p>
        <div class="seg" id="pick">
          <button data-c="super">Superposition</button>
          <button data-c="bell" class="on">Bell pair</button>
          <button data-c="ghz">GHZ</button>
          <button data-c="grover">Grover</button>
        </div>
        <div class="circ" id="circ"></div>
        <p class="note" id="note"></p>
        <div class="row">
          <span class="field">shots <input type="number" id="shots" min="1" max="100000" value="1024"></span>
          <button class="btn" id="run">Run ▸</button>
        </div>
      </div>
      <div class="card">
        <p class="ck">Measured counts · <span id="bk" class="muted"></span></p>
        <div class="hist" id="hist"><p class="muted">Press Run.</p></div>
        <div class="qasm" id="qasm" hidden></div>
      </div>
    </div>`;
  let cur = "bell";
  const circ = view.querySelector("#circ"), note = view.querySelector("#note");
  const hist = view.querySelector("#hist"), qasmEl = view.querySelector("#qasm");
  view.querySelector("#bk").textContent = activeBackend().name || "Local simulator";
  function renderCirc() {
    circ.innerHTML = CIRC_GATES[cur].split(" · ").map((g) => `<span class="gate">${esc(g)}</span>`).join('<span class="sep">›</span>');
    note.textContent = CIRC_NOTE[cur];
  }
  async function run() {
    const shots = Math.max(1, Math.min(100000, parseInt(view.querySelector("#shots").value, 10) || 1024));
    hist.innerHTML = '<p class="muted">Running…</p>';
    const res = await Q.run(cur, shots);
    if (!res.ok) { hist.innerHTML = `<p class="warn">Backend error — ${esc(res.error)}</p>`; return; }
    const r = res.result;
    hist.innerHTML = histHTML(r.counts, r.shots, r.exact);
    if (r.qasm) { qasmEl.hidden = false; qasmEl.innerHTML = `<button class="copy" data-copy="${esc(r.qasm)}">Copy QASM</button><pre>${esc(r.qasm)}</pre>`; copyBtnWire(qasmEl); }
    const top = Object.keys(r.counts).sort((a, b) => r.counts[b] - r.counts[a])[0];
    pushRecent({ title: cur + " · " + shots + " shots", meta: (r.backend || "local") + " · top |" + top + "⟩" });
  }
  view.querySelector("#pick").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-c]"); if (!b) return;
    cur = b.getAttribute("data-c");
    view.querySelectorAll("#pick button").forEach((x) => x.classList.toggle("on", x === b));
    renderCirc(); run();
  });
  view.querySelector("#run").addEventListener("click", run);
  renderCirc(); run();
};

views.circuits = async function () {
  const list = await Q.list();
  view.innerHTML = `
    <div class="vhead"><p class="vk">Library</p><h1 class="vh">Circuits</h1>
      <p class="vsub">Built-in circuits, each exported as OpenQASM 3 you can copy and run anywhere.</p></div>
    <div class="clist" id="clist"></div>`;
  const cl = view.querySelector("#clist");
  for (const c of list) {
    const qasm = await Q.qasm(c.key);
    const el = document.createElement("div");
    el.className = "cc";
    el.innerHTML = `<h3>${esc(c.key)}</h3><p>${esc(c.note)}</p>
      <div class="cact"><button class="btn ghost" data-open="${esc(c.key)}">Open in Lab</button>
      <button class="btn ghost" data-copy="${esc(qasm)}">Copy QASM</button></div>`;
    cl.appendChild(el);
  }
  copyBtnWire(cl);
  cl.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => go("lab")));
};

views.draw = function () {
  view.innerHTML = `
    <div class="vhead"><p class="vk">For web3 — provably fair</p><h1 class="vh">Fair draw</h1>
      <p class="vsub">Raffles, NFT whitelists, airdrops — picked from a real quantum measurement and verifiable by anyone. Commit a hash before the draw (post it on Robinhood Chain or any EVM), reveal the seed after, and the winner is locked in advance. No trust in you required.</p></div>
    <div class="grid2">
      <div class="card">
        <p class="ck">Entries — one per line</p>
        <textarea id="entries">0x4e8f…a21c
0x9c01…77be
vitalik.eth
mythicals.eth
0xA0b8…6eB4</textarea>
        <div class="row" style="margin-top:14px">
          <button class="btn" id="commit">1 · Create commitment</button>
          <button class="btn ghost" id="reveal" disabled>2 · Reveal winner</button>
        </div>
        <p class="hint" id="commitout" style="margin-top:14px;word-break:break-all"></p>
      </div>
      <div class="card"><p class="ck">Result</p>
        <div id="out"><p class="warn">Create a commitment, post it on-chain, then reveal.</p></div></div>
    </div>
    <div class="card" style="margin-top:16px;max-width:none">
      <p class="ck">3 · Verify anyone’s draw</p>
      <textarea id="proofin" placeholder="Paste a proof JSON here to check it…" style="min-height:96px"></textarea>
      <div class="row" style="margin-top:12px"><button class="btn ghost" id="verifybtn">Verify proof</button></div>
      <div id="verifyout" style="margin-top:12px"></div>
    </div>`;
  let state = null;
  const out = view.querySelector("#out"), cout = view.querySelector("#commitout");
  const revealB = view.querySelector("#reveal");

  view.querySelector("#commit").addEventListener("click", async () => {
    const entries = view.querySelector("#entries").value.split("\n").map((s) => s.trim()).filter(Boolean);
    if (entries.length < 2) { cout.innerHTML = '<span style="color:var(--text2)">Add at least two entries.</span>'; return; }
    const c = await Q.commit(entries);
    state = { seed: c.seed, entries };
    cout.innerHTML = `Commitment — <b style="color:var(--text)">post on-chain before revealing</b>:<br>0x${c.commitment} <button class="btn ghost" data-copy="0x${c.commitment}" style="padding:3px 9px;font-size:10px">copy</button>`;
    copyBtnWire(cout);
    revealB.disabled = false;
    out.innerHTML = '<p class="warn">Commitment locked. Post it, then reveal.</p>';
  });

  revealB.addEventListener("click", async () => {
    if (!state) return;
    const r = await Q.reveal(state.seed, state.entries);
    const proofStr = JSON.stringify(r.proof, null, 2);
    out.innerHTML = `<div class="winwrap"><p class="wk">Winner · verifiable</p>
      <p class="win">${esc(r.winner)}</p>
      <p class="wmeta">index ${r.index} / ${r.nEntries} · equal odds 1/${r.nEntries}</p>
      <div class="row" style="margin-top:12px"><button class="btn ghost" data-copy='${esc(proofStr)}'>Copy proof</button></div></div>`;
    copyBtnWire(out);
    pushRecent({ title: "fair draw", meta: r.nEntries + " entries → " + r.winner });
  });

  view.querySelector("#verifybtn").addEventListener("click", async () => {
    const vout = view.querySelector("#verifyout");
    let proof;
    try { proof = JSON.parse(view.querySelector("#proofin").value); } catch (e) { vout.innerHTML = '<span class="warn">That is not valid JSON.</span>'; return; }
    const v = await Q.verify(proof);
    vout.innerHTML = v.ok
      ? `<span style="color:#8fe3bf">✓ Verified — winner <b style="color:#fff">${esc(proof.winner)}</b> matches the commitment. Not tampered with.</span>`
      : `<span style="color:#f1a0a8">✗ Does not verify — commitment ${v.commitOk ? "ok" : "MISMATCH"}, winner ${v.winnerOk ? "ok" : "MISMATCH"}.</span>`;
  });
};

views.seed = function () {
  view.innerHTML = `
    <div class="vhead"><p class="vk">Quantum RNG</p><h1 class="vh">Quantum seed</h1>
      <p class="vsub">A random hex seed drawn from real measurements of qubits in superposition. For on-chain fairness; connect a QPU backend for hardware-sourced randomness.</p></div>
    <div class="card" style="max-width:720px">
      <p class="ck">Generate</p>
      <div class="row"><span class="field">bits
        <select id="bits" style="background:var(--bg2);border:1px solid var(--line2);border-radius:4px;color:var(--text);font-family:var(--mono);padding:9px 11px">
          <option>128</option><option selected>256</option><option>512</option></select></span>
        <button class="btn" id="gen">Generate ▸</button></div>
      <div id="seedout" style="margin-top:20px"><p class="muted">No seed yet.</p></div>
    </div>`;
  view.querySelector("#gen").addEventListener("click", async () => {
    const bits = +view.querySelector("#bits").value;
    const s = await Q.seed(bits);
    view.querySelector("#seedout").innerHTML =
      `<p class="wk">${bits}-bit quantum seed</p><p class="seedv">${esc(s)}</p>
       <div class="row" style="margin-top:12px"><button class="btn ghost" data-copy="${esc(s)}">Copy</button></div>`;
    copyBtnWire(view.querySelector("#seedout"));
    pushRecent({ title: "seed", meta: bits + "-bit · " + s.slice(0, 12) + "…" });
  });
};

views.backends = function () {
  view.innerHTML = `
    <div class="vhead"><p class="vk">Where circuits run</p><h1 class="vh">Backends</h1>
      <p class="vsub">The local simulator is always available. Add an OpenQASM-compatible endpoint to run on real hardware through your own account — credentials stay on this machine, and we add no markup.</p></div>
    <div class="bk-list" id="bklist"></div>
    <div class="card" style="max-width:560px">
      <p class="ck">Add / edit remote backend</p>
      <div class="fieldcol">
        <label>Name<input type="text" id="bname" placeholder="e.g. My QPU gateway"></label>
        <label>Endpoint URL<input type="text" id="burl" placeholder="https://…/openqasm"></label>
        <label>API token (optional)<input type="password" id="btoken" placeholder="stored locally only"></label>
        <p class="hint">Contract: POST { openqasm, shots } → { counts } (or { job_id } then poll). Works with any compatible gateway.</p>
        <div class="row"><button class="btn" id="bsave">Save backend</button></div>
      </div>
    </div>`;
  const bklist = view.querySelector("#bklist");
  function render() {
    bklist.innerHTML = (cfg.backends || []).map((bk, i) => {
      const act = i === cfg.active;
      return `<div class="bk ${act ? "active" : ""}">
        <span class="bn">${esc(bk.name || bk.url || "backend")}</span><span class="bt">${bk.kind}</span>
        ${act ? '<span class="badge">Active</span>' : `<button class="use" data-use="${i}">Use</button>`}
        ${bk.kind !== "local" ? `<button class="use" data-del="${i}" style="margin-left:8px">Remove</button>` : ""}
      </div>`;
    }).join("");
    bklist.querySelectorAll("[data-use]").forEach((x) => x.addEventListener("click", async () => {
      cfg.active = +x.getAttribute("data-use"); await save(); render(); syncBackendFoot();
    }));
    bklist.querySelectorAll("[data-del]").forEach((x) => x.addEventListener("click", async () => {
      const i = +x.getAttribute("data-del"); cfg.backends.splice(i, 1);
      if (cfg.active >= cfg.backends.length) cfg.active = 0; await save(); render(); syncBackendFoot();
    }));
  }
  view.querySelector("#bsave").addEventListener("click", async () => {
    const name = view.querySelector("#bname").value.trim();
    const url = view.querySelector("#burl").value.trim();
    const token = view.querySelector("#btoken").value.trim();
    if (!/^https?:\/\//.test(url)) { alert("Enter a valid http(s) endpoint URL."); return; }
    cfg.backends.push({ kind: "http", name: name || url, url, token });
    cfg.active = cfg.backends.length - 1;
    await save(); render(); syncBackendFoot();
    view.querySelector("#bname").value = view.querySelector("#burl").value = view.querySelector("#btoken").value = "";
  });
  render();
};

async function save() {
  const prev = (await window.mythicals.getConfig()) || {};
  await window.mythicals.setConfig(Object.assign({}, prev, { backends: cfg.backends, active: cfg.active }));
}

function go(v) {
  nav.querySelectorAll(".nav-i").forEach((b) => b.classList.toggle("on", b.getAttribute("data-v") === v));
  (views[v] || views.lab)();
}
nav.addEventListener("click", (e) => {
  const b = e.target.closest(".nav-i"); if (!b) return; go(b.getAttribute("data-v"));
});

/* ---------- boot ---------- */
(async function () {
  try {
    const c = await window.mythicals.getConfig();
    if (c && Array.isArray(c.backends) && c.backends.length) { cfg.backends = c.backends; cfg.active = c.active || 0; }
    else { await save(); }
  } catch (e) {}
  syncBackendFoot(); renderRecent(); go("lab");
})();
