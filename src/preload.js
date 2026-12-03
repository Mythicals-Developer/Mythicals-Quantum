const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("mythicals", {
  getConfig: () => ipcRenderer.invoke("config:get"),
  setConfig: (cfg) => ipcRenderer.invoke("config:set", cfg),
  sendChat: (messages) => ipcRenderer.send("chat:send", { messages }),
  onChunk: (cb) => ipcRenderer.on("chat:chunk", (_e, d) => cb(d)),
  onDone: (cb) => ipcRenderer.on("chat:done", () => cb()),
  onError: (cb) => ipcRenderer.on("chat:error", (_e, d) => cb(d))
});
