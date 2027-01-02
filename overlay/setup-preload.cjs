const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("setup", {
  start: () => ipcRenderer.invoke("setup-start"),
  connect: (url, code) => ipcRenderer.invoke("setup-connect", url, code),
});
