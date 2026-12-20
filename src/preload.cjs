const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("calendar", {
  logout: () => ipcRenderer.invoke("logout"),
  resolve: (i, f) => ipcRenderer.invoke("resolve", i, f),
  data: () => ipcRenderer.invoke("data"),
  login: () => ipcRenderer.invoke("login"),
  sync: () => ipcRenderer.invoke("sync"),
  edit: (x) => ipcRenderer.invoke("edit", x),
  settings: (x) => ipcRenderer.invoke("settings", x),
  monitors: () => ipcRenderer.invoke("monitors"),
  hide: () => ipcRenderer.invoke("hide"),
  onData: (f) => ipcRenderer.on("data", (_, x) => f(x)),
});
