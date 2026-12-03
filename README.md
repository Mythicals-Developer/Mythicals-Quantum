<div align="center">

<img src="assets/banner.png" alt="Mythicals — A quantum workbench" width="100%" />

<br/><br/>

[![License: MIT](https://img.shields.io/badge/License-MIT-edeef1.svg?style=flat-square&labelColor=09090b)](LICENSE)
[![npm](https://img.shields.io/badge/npm-%40mythicals__agents%2Fmythicals-cb3837.svg?style=flat-square&labelColor=09090b)](https://www.npmjs.com/package/@mythicals_agents/mythicals)
[![Node](https://img.shields.io/badge/node-%3E%3D18-3c873a.svg?style=flat-square&labelColor=09090b)](https://nodejs.org)
[![Platforms](https://img.shields.io/badge/platforms-macOS%20%7C%20Windows%20%7C%20Linux-8a8b94.svg?style=flat-square&labelColor=09090b)](#install)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-edeef1.svg?style=flat-square&labelColor=09090b)](#contributing)

> **100% free · 100% open source.** Your qubits, your machine, your keys.

</div>

---

## Table of contents

- [What is Mythicals?](#what-is-mythicals)
- [Why it's different](#why-its-different)
- [Features](#features)
- [Quick start](#quick-start)
- [Install](#install)
- [The CLI](#the-cli)
- [The desktop app](#the-desktop-app)
- [The quantum engine](#the-quantum-engine)
- [OpenQASM 3 export](#openqasm-3-export)
- [Backends — local & remote](#backends--local--remote)
- [Verifiable fair draw (web3)](#verifiable-fair-draw-web3)
- [Quantum random seed](#quantum-random-seed)
- [Architecture](#architecture)
- [Project layout](#project-layout)
- [Development & testing](#development--testing)
- [Honesty & scope](#honesty--scope)
- [Security](#security)
- [Contributing](#contributing)
- [Roadmap](#roadmap)
- [FAQ](#faq)
- [License](#license)

---

## What is Mythicals?

Mythicals is an **open-source quantum computing toolkit**: a desktop app and a CLI that let you **build and simulate quantum circuits on your own computer** — real complex amplitudes, real gates, real measurement — and then **run them on real quantum hardware** through your own provider account when you're ready.

Nothing here is a mock-up. The simulator computes genuine quantum mechanics (run a circuit twice and the counts change, because the qubits really collapse), measurements are sampled with a cryptographic RNG, and the fair-draw is made **trustless** with a commit–reveal scheme you can post on any chain.

> **The core idea:** your qubits, your machine, your keys. We have no servers you depend on, hold no account for you, and take no cut of anything.

---

## Why it's different

| | Most quantum tooling | **Mythicals** |
|---|---|---|
| Account | Required | **None** — runs locally |
| Telemetry | Often on | **Off by default** |
| Simulator | Cloud / heavyweight | **Built-in, offline, instant** |
| Hardware | Locked to one vendor | **Bring your own** (IBM Quantum, AWS Braket, any OpenQASM endpoint) |
| Pricing | Markup / credits / seats | **$0 for the app; pay your provider directly, no markup** |
| Randomness | "Trust us" | **Commit–reveal, verifiable on-chain** |
| Source | Closed | **MIT, read & fork everything** |

---

## Features

- **State-vector simulator** — up to ~26 qubits locally, offline, no account.
- **Full gate set** — `H X Y Z S T CX CZ CCZ RX RY RZ SWAP`.
- **Built-in circuits** — superposition, Bell pair, GHZ, Grover search.
- **OpenQASM 3 export** — every circuit is plain, portable code.
- **Real measurement** — counts, histograms, exact probabilities, configurable shots.
- **Backends** — the local simulator, or any OpenQASM-compatible remote endpoint with your own credentials.
- **Verifiable fair draw** — pick a raffle/whitelist winner nobody can rig (commit–reveal + quantum seed).
- **Quantum random seed** — a cryptographic-strength hex seed from real measurements.

---

## Quick start

```bash
npx @mythicals_agents/mythicals            # launches the desktop app
npx @mythicals_agents/mythicals sim bell   # or run a circuit in the terminal
```

```text
  backend: local-simulator · shots: 1024

  |00⟩  ████████████████████████  512  50.0%  exact 50.0%
  |11⟩  ████████████████████████  512  50.0%  exact 50.0%
```

---

## Install

**From npm:**
```bash
npm i -g @mythicals_agents/mythicals   # then: mythicals
# or one-off: npx @mythicals_agents/mythicals
```

**From source:**
```bash
git clone https://github.com/Mythicals-Developer/Mythicals-Quantum.git
cd Mythicals-Quantum
npm install
npm start          # desktop app
node bin/cli.js    # CLI
```

Requires **Node ≥ 18**.

---

## The CLI

```bash
mythicals sim <circuit> [--shots N] [--backend URL] [--token T]   # run a circuit → histogram
mythicals qasm <circuit>                                          # print OpenQASM 3
mythicals draw <file|entries...>                                  # fair winner from a real measurement
mythicals seed [--bits N]                                         # quantum random hex seed
mythicals list                                                    # list built-in circuits
mythicals help                                                    # usage
mythicals                                                         # (no subcommand) launch the desktop app
```

Circuits: `super` · `bell` · `ghz` · `grover`.

```bash
mythicals sim grover --shots 4096           # |101⟩ amplified to ~78%
mythicals qasm ghz > ghz.qasm               # export OpenQASM 3
mythicals draw whitelist.txt                # pick a fair winner
mythicals sim bell --backend https://my-qpu.example/v1 --token $QPU_TOKEN
```

---

## The desktop app

A clean, monochrome workbench with five views:

| View | What it does |
|---|---|
| **Lab** | Pick a circuit, set shots, **Run** → live histogram + OpenQASM. |
| **Circuits** | The built-in library; inspect and copy OpenQASM. |
| **Fair draw** | Commit → reveal → verify a provably-fair winner. |
| **Quantum seed** | Generate a 128/256/512-bit random seed. |
| **Backends** | The local simulator, or add a remote endpoint (URL + token, stored locally). |

---

## The quantum engine

A dependency-free state-vector simulator (`src/quantum/engine.js`). Amplitudes are stored as two `Float64Array`s (real/imag); single- and multi-controlled unitaries are applied in place.

```js
const q = require("./src/quantum/engine");

const res = q.simulate("bell", 4096);
console.log(res.counts);   // { '00': ~2048, '11': ~2048 }
console.log(res.exact);    // { '00': 0.5, '11': 0.5 }
console.log(res.qasm);     // OpenQASM 3 source

const { QReg } = q;
const r = new QReg(3);
r.h(0).cx(0, 1).cx(1, 2);  // GHZ
console.log(r.measure(1000).counts);
```

**Verified** by the test suite: normalization (Σ|αᵢ|² = 1), exact Bell/GHZ distributions, Grover amplifying |101⟩ to ~78 %, H·H = identity, sampling convergence.

---

## OpenQASM 3 export

```qasm
OPENQASM 3.0;
include "stdgates.inc";
qubit[2] q;
bit[2] c;
h q[0];
cx q[0], q[1];
c = measure q;
```

---

## Backends — local & remote

Runs on the **built-in local simulator** by default. For real hardware, add a remote **OpenQASM-compatible endpoint** (your own gateway, or a proxy in front of IBM Quantum / AWS Braket). Credentials live only on your machine.

```http
POST <url>            { "openqasm": "...", "shots": 1024 }   ->  { "counts": { "00": 511, "11": 513 } }
GET  <url>/<job_id>                                          ->  { "status": "completed", "counts": {...} }
```

You pay the provider **directly** — Mythicals adds no markup and never sees the money.

**IBM Quantum hardware** is supported via the included **[Qiskit bridge](bridge/)**: a tiny
server that submits your OpenQASM to IBM through the official `qiskit-ibm-runtime` SDK and
speaks the contract above. Install qiskit, set your own IBM token, run `bridge/ibm_bridge.py`,
then point a backend at `http://localhost:8787`. It is real code against the official SDK
(not a simulation and not an animation) — bring your own IBM account to run it on physical
hardware.

---

## Verifiable fair draw (web3)

Pick a winner **nobody can rig** — not even you:

1. **Commit** — the app measures a quantum seed and hashes it with your entries. Post the `commitment` on-chain **before** drawing.
2. **Reveal** — reveal the seed. The winner is a fixed `SHA-256(seed + entries) mod N`, so it can't be changed afterwards.
3. **Verify** — anyone pastes the proof and confirms the winner matches the commitment.

```js
const q = require("./src/quantum/engine");
const entries = ["0xA11c", "vitalik.eth", "mythicals.eth", "0xBeef"];
const c = q.commit(entries);          // post c.commitment on-chain first
const r = q.reveal(c.seed, entries);  // winner + a shareable proof
q.verify(r.proof, entries);           // { ok: true, ... } — tamper-evident
```

Tampering with the winner **or** the entry list makes `verify` return `ok: false`.

---

## Quantum random seed

```bash
mythicals seed --bits 256
# 0x8f3a… (256-bit, from real measurements of qubits in superposition)
```

The circuit is genuine quantum mechanics; the sampling uses a cryptographic RNG. For **hardware-sourced** randomness, connect a real QPU; the same scheme runs unchanged.

---

## Architecture

```
          ┌────────────────────────────────────────────┐
          │              Quantum core (JS)              │
          │  engine.js  — state-vector sim, gates,      │
          │               OpenQASM, measure, fair-draw  │
          │  backends.js — local sim | remote endpoint  │
          └───────────────┬───────────────┬────────────┘
                          │               │
        ┌─────────────────▼──┐     ┌───────▼────────────┐
        │  Desktop app        │     │  CLI (bin/cli.js)  │
        │  (Electron)         │     │  sim/qasm/draw/…   │
        │  main ↔ preload ↔ UI│     └────────────────────┘
        └─────────────────────┘
```

---

## Project layout

```
.
├── bin/cli.js              # the CLI
├── src/
│   ├── main.js             # Electron main (IPC → engine)
│   ├── preload.js          # window.mythicals.quantum.*
│   ├── quantum/
│   │   ├── engine.js       # state-vector simulator + fair-draw
│   │   └── backends.js     # local + remote backends
│   └── renderer/           # the app UI (Lab/Circuits/Draw/Seed/Backends)
├── test/engine.test.js     # 16 assertions
├── package.json
├── LICENSE
└── README.md
```

---

## Development & testing

```bash
npm install
npm start                       # launch the app
npm test                        # 16 passed, 0 failed
npm run cli -- sim bell --shots 4096
```

The tests cover normalization, Bell/GHZ exactness, Grover amplification, gate identities, measurement sampling, OpenQASM export, fair-draw fairness & tamper detection, and seed format.

---

## Honesty & scope

- ✅ The simulator, measurements, OpenQASM, fair-draw and seed are all **real**.
- ⚠️ Local randomness is a **cryptographic RNG** sampling a real quantum distribution — for *physically-sourced* randomness, connect real hardware.
- ❌ It does **not** do: AI/chat, a hosted cloud that runs your tasks, a mobile app, Telegram/Discord bots, or voice. Those don't exist and are never pretended to.

---

## Security

- Backend credentials live **only** on your machine (OS user-data folder, e.g. `%APPDATA%/mythicals`), git-ignored and never bundled.
- No telemetry by default; the app talks only to the backend URL you configure.
- Please report vulnerabilities via a private GitHub security advisory rather than a public issue.

---

## Contributing

This is a **big, open project** and contributions are welcome — new gates, backends, visualizations, docs, tests, or a native IBM Quantum / Braket adapter.

1. Fork and branch: `git checkout -b feat/my-thing`.
2. `npm install && npm test`.
3. Keep it honest — only ship features that actually work.
4. Open a pull request with a clear description.

See the [contributors graph](https://github.com/Mythicals-Developer/Mythicals-Quantum/graphs/contributors).

---

## Roadmap

- [x] **IBM Quantum** bridge ([`bridge/`](bridge/)) — real code on IBM's official SDK (bring your own token)
- [ ] Native in-process IBM Quantum / AWS Braket adapters
- [ ] Noise models (depolarizing, readout error, calibration)
- [ ] Bloch-sphere & density-matrix visualizations
- [ ] OpenQASM 3 **import** (not just export)
- [ ] On-chain verifier contract for the fair-draw proof
- [ ] More circuits (QFT, teleportation, Deutsch–Jozsa)

---

## FAQ

**Is it really free?** Yes — MIT. The app costs nothing; you only ever pay your chosen QPU provider, directly.

**Do I need an account?** No. Build and simulate fully offline.

**How many qubits?** ~26 locally (memory-bound; the state vector is 2ⁿ complex numbers). More needs real hardware.

---

## License

[MIT](LICENSE) © 2026 Mythicals and contributors.
