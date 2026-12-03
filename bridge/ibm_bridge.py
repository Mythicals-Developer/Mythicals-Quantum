#!/usr/bin/env python3
"""
Mythicals IBM Quantum bridge — run your OpenQASM circuits on real IBM hardware.

This is a tiny HTTP server that speaks the Mythicals backend contract:

    POST /            { "openqasm": "...", "shots": 1024 }  ->  { "counts": {...}, "backend": "...", "shots": N }
    GET  /v1/backends                                       ->  { "backends": ["ibm_...","..."] }
    GET  /health                                            ->  { "ok": true, ... }

It uses the OFFICIAL qiskit-ibm-runtime SDK (SamplerV2), so IBM's REST details
and auth are handled by IBM's own library — not re-implemented here. Point the
Mythicals app/CLI at this bridge as a remote backend:

    mythicals sim bell --shots 4096 --backend http://localhost:8787

Setup
-----
    pip install "qiskit>=1.2" "qiskit-ibm-runtime>=0.30"
    export IBM_QUANTUM_TOKEN="<your IBM Quantum API token>"   # from quantum.ibm.com
    # optional:
    export IBM_CHANNEL="ibm_quantum"          # newer accounts: "ibm_cloud" / "ibm_quantum_platform"
    export IBM_BACKEND=""                      # a specific backend, else least-busy real device
    export IBM_BRIDGE_PORT="8787"
    python ibm_bridge.py

Honest notes
------------
- Real-hardware jobs QUEUE and consume real QPU time under IBM's own terms/pricing.
  Mythicals adds nothing and never sees your token — it lives only in this process.
- qiskit-ibm-runtime's API evolves; versions are pinned above. If IBM changes the
  SDK, update the pins. This talks to the real service via the official client; it
  is not a simulation and not a canned animation.
"""

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("IBM_BRIDGE_PORT", "8787"))
TOKEN = os.environ.get("IBM_QUANTUM_TOKEN", "")
CHANNEL = os.environ.get("IBM_CHANNEL", "ibm_quantum")
BACKEND_NAME = os.environ.get("IBM_BACKEND", "").strip()

_service = None  # cached QiskitRuntimeService


def get_service():
    """Create (once) and return a QiskitRuntimeService."""
    global _service
    if _service is not None:
        return _service
    from qiskit_ibm_runtime import QiskitRuntimeService
    if TOKEN:
        _service = QiskitRuntimeService(channel=CHANNEL, token=TOKEN)
    else:
        # falls back to a previously saved account (QiskitRuntimeService.save_account)
        _service = QiskitRuntimeService()
    return _service


def pick_backend(service):
    if BACKEND_NAME:
        return service.backend(BACKEND_NAME)
    return service.least_busy(operational=True, simulator=False)


def run_openqasm(openqasm: str, shots: int):
    """Transpile an OpenQASM 3 string and run it on real IBM hardware via SamplerV2."""
    from qiskit import qasm3
    from qiskit_ibm_runtime import SamplerV2
    from qiskit.transpiler.preset_passmanagers import generate_preset_pass_manager

    service = get_service()
    backend = pick_backend(service)

    circuit = qasm3.loads(openqasm)
    pm = generate_preset_pass_manager(optimization_level=1, backend=backend)
    isa = pm.run(circuit)

    sampler = SamplerV2(mode=backend)
    job = sampler.run([isa], shots=int(shots))
    result = job.result()
    pub = result[0]

    counts = extract_counts(pub.data)
    return {"counts": counts, "backend": backend.name, "shots": int(shots), "job_id": job.job_id()}


def extract_counts(data):
    """Pull measurement counts from a SamplerV2 DataBin, whatever the register is named."""
    # try the mapping interface first (newer qiskit)
    names = []
    try:
        names = list(data.keys())
    except Exception:
        names = [n for n in dir(data)
                 if not n.startswith("_") and hasattr(getattr(data, n, None), "get_counts")]
    # common names our circuits use, then anything else
    for pref in ("c", "meas"):
        if pref in names:
            names = [pref] + [n for n in names if n != pref]
            break
    for n in names:
        reg = getattr(data, n, None)
        if reg is not None and hasattr(reg, "get_counts"):
            return reg.get_counts()
    raise RuntimeError("no classical register with counts found in result")


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *a):  # quieter
        pass

    def do_GET(self):
        if self.path.rstrip("/") == "/health":
            return self._send(200, {"ok": True, "service": "mythicals-ibm-bridge", "channel": CHANNEL})
        if self.path.rstrip("/") == "/v1/backends":
            try:
                svc = get_service()
                names = [b.name for b in svc.backends(operational=True)]
                return self._send(200, {"backends": names})
            except Exception as e:
                return self._send(500, {"error": str(e)})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
            payload = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self._send(400, {"error": "invalid JSON body"})
        qasm = payload.get("openqasm") or payload.get("qasm")
        shots = payload.get("shots", 1024)
        if not qasm:
            return self._send(400, {"error": "missing 'openqasm'"})
        try:
            return self._send(200, run_openqasm(qasm, shots))
        except ModuleNotFoundError as e:
            return self._send(500, {"error": "qiskit not installed: " + str(e),
                                    "hint": 'pip install "qiskit>=1.2" "qiskit-ibm-runtime>=0.30"'})
        except Exception as e:
            return self._send(500, {"error": type(e).__name__ + ": " + str(e)})


def main():
    if not TOKEN:
        print("[warn] IBM_QUANTUM_TOKEN not set — relying on a saved IBM account, if any.")
    print(f"Mythicals IBM bridge on http://localhost:{PORT}  (channel={CHANNEL}, "
          f"backend={BACKEND_NAME or 'least-busy real device'})")
    print(f"Point the app/CLI at it:  mythicals sim bell --backend http://localhost:{PORT}")
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
