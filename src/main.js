const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const engine = require("./quantum/engine");
const backends = require("./quantum/backends");

const CFG = () => path.join(app.getPath("userData"), "config.json");

function readConfig() {
  try { return JSON.parse(fs.readFileSync(CFG(), "utf8")); }
  catch { return { baseUrl: "", apiKey: "", model: "", system: "You are Mythicals, a concise, capable agent." }; }
}
function writeConfig(cfg) {
  try { fs.writeFileSync(CFG(), JSON.stringify(cfg, null, 2)); return true; } catch { return false; }
}

// Pick the active provider (new multi-provider config, with legacy fallback).
function activeProvider(cfg) {
  if (Array.isArray(cfg.providers) && cfg.providers.length) {
    const i = Math.min(Math.max(0, cfg.active || 0), cfg.providers.length - 1);
    return cfg.providers[i] || {};
  }
  return { baseUrl: cfg.baseUrl, apiKey: cfg.apiKey, model: cfg.model };
}

// Build an OpenAI-compatible base URL from either a full URL or a RunPod endpoint id.
function resolveBase(cfg) {
  let b = (cfg.baseUrl || "").trim().replace(/\/+$/, "");
  if (!b) return "";
  if (!/^https?:\/\//.test(b)) {
    // treat as RunPod serverless endpoint id
    b = `https://api.runpod.ai/v2/${b}/openai/v1`;
  }
  if (!/\/v1$/.test(b) && !/\/openai\/v1$/.test(b)) b = b + "/v1";
  return b;
}

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1120, height: 780, minWidth: 720, minHeight: 520,
    backgroundColor: "#09090b",
    title: "Mythicals",
    icon: path.join(__dirname, "..", "assets", process.platform === "win32" ? "icon.ico" : "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true, nodeIntegration: false
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, "renderer", "index.html"));
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

ipcMain.handle("config:get", () => readConfig());
ipcMain.handle("config:set", (_e, cfg) => writeConfig(cfg));

/* ---- quantum core (real) ---- */
// pick the active quantum backend from config (defaults to the local simulator)
function activeBackend() {
  const cfg = readConfig();
  if (Array.isArray(cfg.backends) && cfg.backends.length) {
    const i = Math.min(Math.max(0, cfg.active || 0), cfg.backends.length - 1);
    return cfg.backends[i] || { kind: "local", name: "Local simulator" };
  }
  return { kind: "local", name: "Local simulator" };
}

ipcMain.handle("q:list", () => Object.keys(engine.LIB).map((k) => ({ key: k, note: engine.LIB[k].note })));
ipcMain.handle("q:qasm", (_e, nameOrSpec) =>
  engine.toQASM(typeof nameOrSpec === "string" ? engine.spec(nameOrSpec) : nameOrSpec));
ipcMain.handle("q:simulate", (_e, nameOrSpec, shots) => engine.simulate(nameOrSpec, shots));
ipcMain.handle("q:draw", (_e, entries) => engine.draw(entries));
ipcMain.handle("q:seed", (_e, bits) => engine.seed(bits));
// verifiable fair draw (commit / reveal / verify) — web3-ready
ipcMain.handle("q:commit", (_e, entries) => engine.commit(entries));
ipcMain.handle("q:reveal", (_e, seed, entries) => engine.reveal(seed, entries));
ipcMain.handle("q:verify", (_e, proof, entries) => engine.verify(proof, entries));
// submit to the configured backend (local simulator, or a remote QPU gateway)
ipcMain.handle("q:run", async (_e, nameOrSpec, shots) => {
  try { return { ok: true, result: await backends.run(activeBackend(), nameOrSpec, shots) }; }
  catch (err) { return { ok: false, error: String(err && err.message || err) }; }
});

// Streaming chat to an OpenAI-compatible endpoint (RunPod vLLM, etc.)
ipcMain.on("chat:send", async (e, payload) => {
  const cfg = readConfig();
  const prov = activeProvider(cfg);
  const base = resolveBase(prov);
  const send = (ch, d) => { if (!win.isDestroyed()) win.webContents.send(ch, d); };
  if (!base) { send("chat:error", "No endpoint configured. Open Settings and add a provider (endpoint + API key)."); return; }
  try {
    const res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(prov.apiKey ? { "Authorization": "Bearer " + prov.apiKey } : {})
      },
      body: JSON.stringify({
        model: prov.model || "default",
        stream: true,
        messages: [
          ...(cfg.system ? [{ role: "system", content: cfg.system }] : []),
          ...payload.messages
        ]
      })
    });
    if (!res.ok) {
      const t = await res.text().catch(() => "");
      send("chat:error", `HTTP ${res.status} — ${t.slice(0, 300) || res.statusText}`);
      return;
    }
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") { send("chat:done"); return; }
        try {
          const j = JSON.parse(data);
          const delta = j.choices?.[0]?.delta?.content || "";
          if (delta) send("chat:chunk", delta);
        } catch { /* ignore keepalive */ }
      }
    }
    send("chat:done");
  } catch (err) {
    send("chat:error", String(err && err.message || err));
  }
});
