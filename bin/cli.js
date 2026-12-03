#!/usr/bin/env node
"use strict";
/* Mythicals CLI — quantum core, usable without the UI.
   With a subcommand it runs the engine directly (pure Node, no Electron).
   With no subcommand it launches the desktop app. */

const path = require("path");
const engine = require("../src/quantum/engine");
const backends = require("../src/quantum/backends");

const argv = process.argv.slice(2);
const cmd = argv[0];

function flag(name, def) {
  const i = argv.indexOf("--" + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
}
function bar(frac, w) { const f = Math.round(frac * w); return "█".repeat(f) + "·".repeat(w - f); }

function printCounts(res) {
  const total = Object.values(res.counts).reduce((a, b) => a + b, 0) || 1;
  console.log(`\n  backend: ${res.backend || "local-simulator"} · shots: ${res.shots}\n`);
  Object.keys(res.counts).sort((a, b) => res.counts[b] - res.counts[a]).forEach((k) => {
    const c = res.counts[k], p = (c / total * 100);
    const ex = res.exact && res.exact[k] != null ? `  exact ${(res.exact[k] * 100).toFixed(1)}%` : "";
    console.log(`  |${k}⟩  ${bar(c / total, 24)}  ${String(c).padStart(6)}  ${p.toFixed(1).padStart(5)}%${ex}`);
  });
  console.log("");
}

async function main() {
  switch (cmd) {
    case "sim":
    case "simulate": {
      const name = argv[1] || "bell";
      const shots = +flag("shots", 1024);
      const url = flag("backend", null);
      if (url) {
        const res = await backends.runHTTP({ kind: "http", url, token: flag("token", "") }, name, shots);
        printCounts(res);
      } else {
        printCounts(await backends.runLocal(name, shots));
      }
      break;
    }
    case "qasm": {
      process.stdout.write(engine.toQASM(engine.spec(argv[1] || "bell")));
      break;
    }
    case "draw": {
      const fs = require("fs");
      let entries;
      if (argv[1] && fs.existsSync(argv[1])) entries = fs.readFileSync(argv[1], "utf8").split(/\r?\n/);
      else entries = argv.slice(1);
      const r = engine.draw(entries);
      console.log(`\n  WINNER  →  ${r.winner}`);
      console.log(`  measured |${r.bits}⟩ · ${r.entries} entries · ${r.qubits} qubit(s) · equal odds 1/${r.entries}\n`);
      break;
    }
    case "seed": {
      console.log(engine.seed(+flag("bits", 256)));
      break;
    }
    case "list": {
      console.log("\n  circuits: " + Object.keys(engine.LIB).join(", ") + "\n");
      Object.keys(engine.LIB).forEach((k) => console.log(`  ${k.padEnd(8)} ${engine.LIB[k].note}`));
      console.log("");
      break;
    }
    case "help":
    case "--help":
    case "-h": {
      console.log(`
  mythicals — quantum workbench

  mythicals sim <circuit> [--shots N] [--backend URL] [--token T]
  mythicals qasm <circuit>                  export OpenQASM 3
  mythicals draw <file|entries...>          fair winner from a real measurement
  mythicals seed [--bits N]                 quantum random hex seed
  mythicals list                            list built-in circuits
  mythicals                                 launch the desktop app

  circuits: ${Object.keys(engine.LIB).join(", ")}
`);
      break;
    }
    default: {
      if (cmd) { console.error(`unknown command: ${cmd}\nrun "mythicals help"`); process.exit(1); }
      // no subcommand → launch the Electron app
      let electron;
      try { electron = require("electron"); }
      catch { console.error("Electron not found. Run `npm install` first, or use a subcommand (mythicals help)."); process.exit(1); }
      const { spawn } = require("child_process");
      const child = spawn(electron, [path.join(__dirname, "..")], { stdio: "inherit", windowsHide: false });
      child.on("close", (code) => process.exit(code ?? 0));
    }
  }
}

main().catch((e) => { console.error("error: " + e.message); process.exit(1); });
