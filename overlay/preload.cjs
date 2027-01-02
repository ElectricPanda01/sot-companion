/** The only things the overlay page can ask of this program. */
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("overlayProgram", {
  onKey: (fn) => void ipcRenderer.on("key", (_e, key) => fn(key)),
  onMove: (fn) => void ipcRenderer.on("move", (_e, on) => fn(on)),
  moved: () => ipcRenderer.send("moved"),
  signedOut: () => ipcRenderer.send("signed-out"),
  setKeys: (keys) => ipcRenderer.invoke("set-keys", keys),
  holdKeys: (on) => ipcRenderer.send("hold-keys", on),
  screens: () => ipcRenderer.invoke("screens"),
  setScreen: (id) => ipcRenderer.send("set-screen", id),
});
