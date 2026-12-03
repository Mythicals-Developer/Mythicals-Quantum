const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mythicals", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  setConfig: (cfg) => ipcRenderer.invoke("config:set", cfg),
  sendChat: (messages) => ipcRenderer.send("chat:send", { messages }),
  onChunk: (cb) => ipcRenderer.on("chat:chunk", (_e, d) => cb(d)),
  onDone: (cb) => ipcRenderer.on("chat:done", () => cb()),
  onError: (cb) => ipcRenderer.on("chat:error", (_e, d) => cb(d)),

  // quantum core (real)
  quantum: {
    list: () => ipcRenderer.invoke("q:list"),
    qasm: (c) => ipcRenderer.invoke("q:qasm", c),
    simulate: (c, shots) => ipcRenderer.invoke("q:simulate", c, shots),
    run: (c, shots) => ipcRenderer.invoke("q:run", c, shots),
    draw: (entries) => ipcRenderer.invoke("q:draw", entries),
    seed: (bits) => ipcRenderer.invoke("q:seed", bits),
    commit: (entries) => ipcRenderer.invoke("q:commit", entries),
    reveal: (seed, entries) => ipcRenderer.invoke("q:reveal", seed, entries),
    verify: (proof, entries) => ipcRenderer.invoke("q:verify", proof, entries)
  }
});
