# Mythicals IBM Quantum bridge

Run your Mythicals circuits on **real IBM Quantum hardware**.

This is a small HTTP server that speaks the Mythicals backend contract and forwards
your circuit to IBM using the **official** `qiskit-ibm-runtime` SDK (SamplerV2). It is
real hardware submission — not a simulation, not an animation. Your IBM token lives only
in this process; Mythicals never sees it and adds no markup.

## 1. Install

```bash
pip install "qiskit>=1.2" "qiskit-ibm-runtime>=0.30"
```

## 2. Get an IBM Quantum token

Create a free account at **https://quantum.ibm.com** and copy your API token.

```bash
export IBM_QUANTUM_TOKEN="<your token>"
# optional:
export IBM_CHANNEL="ibm_quantum"     # newer accounts: "ibm_cloud" / "ibm_quantum_platform"
export IBM_BACKEND=""                 # a specific device, else the least-busy real QPU
export IBM_BRIDGE_PORT="8787"
```

## 3. Run the bridge

```bash
python ibm_bridge.py
# Mythicals IBM bridge on http://localhost:8787
```

## 4. Point Mythicals at it

```bash
mythicals sim bell --shots 4096 --backend http://localhost:8787
```

…or in the desktop app: **Backends → Add remote backend →** URL `http://localhost:8787`.

## Contract

| Method | Path | Body | Returns |
|---|---|---|---|
| `POST` | `/` | `{ "openqasm": "...", "shots": 1024 }` | `{ "counts": {...}, "backend": "...", "job_id": "..." }` |
| `GET` | `/v1/backends` | — | `{ "backends": ["ibm_..."] }` |
| `GET` | `/health` | — | `{ "ok": true }` |

## Honest notes

- Real-hardware jobs **queue** and consume real QPU time under **IBM's own terms and pricing**.
  Mythicals is free and takes no cut.
- `qiskit-ibm-runtime`'s API evolves; the versions above are pinned. If IBM changes the SDK,
  bump the pins. This uses the official client end to end.
- The local simulator remains the default and is free; use this bridge only when you want a
  run on physical hardware.
