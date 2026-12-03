/* ============================================================
   Mythicals quantum backends — where a circuit actually runs.
   - local:  the built-in state-vector simulator (always available)
   - http:   submit OpenQASM to any OpenQASM-compatible REST gateway
             (your own, or a provider's), with BYO credentials.
   Credentials live only in the caller's config; nothing is bundled.
   ============================================================ */
"use strict";

var engine = require("./engine");

/* run on the local simulator — real counts, no network */
function runLocal(nameOrSpec, shots) {
  var r = engine.simulate(nameOrSpec, shots);
  return Promise.resolve({ backend: "local-simulator", shots: r.shots, counts: r.counts, exact: r.exact, qasm: r.qasm });
}

/* submit OpenQASM to a remote OpenQASM-compatible endpoint.
   Contract (generic, provider-agnostic):
     POST  <url>            { openqasm, shots }      -> { counts } | { job_id }
     GET   <url>/<job_id>                            -> { status, counts }
   Works today against any gateway that honors it (self-hosted sim server,
   a proxy in front of IBM Quantum / Braket, etc.).

   For IBM Quantum specifically, run the included Qiskit bridge
   (bridge/ibm_bridge.py) — it submits to real hardware via the official
   qiskit-ibm-runtime SDK and speaks this exact contract, so you just point a
   backend at http://localhost:8787. Native in-process adapters may follow.
*/
function runHTTP(cfg, nameOrSpec, shots) {
  if (typeof fetch !== "function") return Promise.reject(new Error("no fetch available in this runtime"));
  var url = String(cfg.url || "").replace(/\/+$/, "");
  if (!/^https?:\/\//.test(url)) return Promise.reject(new Error("backend url must be http(s)"));
  var qasm = typeof nameOrSpec === "string" ? engine.toQASM(engine.spec(nameOrSpec))
    : (nameOrSpec.qasm || engine.toQASM(nameOrSpec));
  var headers = { "Content-Type": "application/json" };
  if (cfg.token) headers["Authorization"] = "Bearer " + cfg.token;

  return fetch(url, { method: "POST", headers: headers, body: JSON.stringify({ openqasm: qasm, shots: shots || 1024 }) })
    .then(function (res) {
      if (!res.ok) return res.text().then(function (t) { throw new Error("HTTP " + res.status + " — " + t.slice(0, 200)); });
      return res.json();
    })
    .then(function (j) {
      if (j && j.counts) return { backend: cfg.name || url, shots: shots || 1024, counts: j.counts, qasm: qasm };
      if (j && j.job_id) return poll(url + "/" + j.job_id, headers, qasm, shots);
      throw new Error("backend returned neither counts nor a job id");
    });
}

function poll(jobUrl, headers, qasm, shots) {
  var tries = 0;
  function once() {
    return fetch(jobUrl, { headers: headers }).then(function (r) { return r.json(); }).then(function (j) {
      if (j.counts || j.status === "completed" || j.status === "DONE") {
        return { backend: jobUrl, shots: shots, counts: j.counts || {}, qasm: qasm };
      }
      if (j.status === "error" || j.status === "ERROR") throw new Error("job failed: " + (j.message || ""));
      if (++tries > 120) throw new Error("job timed out");
      return new Promise(function (ok) { setTimeout(ok, 2000); }).then(once);
    });
  }
  return once();
}

/* pick a backend from a config object and run */
function run(backendCfg, nameOrSpec, shots) {
  var kind = (backendCfg && backendCfg.kind) || "local";
  if (kind === "local") return runLocal(nameOrSpec, shots);
  if (kind === "http") return runHTTP(backendCfg, nameOrSpec, shots);
  return Promise.reject(new Error("unknown backend kind: " + kind));
}

module.exports = { run: run, runLocal: runLocal, runHTTP: runHTTP };
