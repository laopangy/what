const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  platform: process.platform,
  isElectron: true,
  getVersion: () => "1.0.0",
  minimizeWindow: () => ipcRenderer.send("window:minimize"),
  toggleMaximizeWindow: () => ipcRenderer.send("window:toggle-maximize"),
  closeWindow: () => ipcRenderer.send("window:close"),
  notifyRendererReady: () => ipcRenderer.send("renderer:ready"),
});

contextBridge.exposeInMainWorld("startupAPI", {
  getState: () => ipcRenderer.invoke("startup:get-state"),
  onProgress: (callback) => {
    const listener = (_event, state) => callback(state);
    ipcRenderer.on("startup:progress", listener);
    return () => ipcRenderer.removeListener("startup:progress", listener);
  },
  onLogPath: (callback) => {
    const listener = (_event, logPath) => callback(logPath);
    ipcRenderer.on("startup:log-path", listener);
    return () => ipcRenderer.removeListener("startup:log-path", listener);
  },
  retry: () => ipcRenderer.send("startup:retry"),
  enterApp: () => ipcRenderer.send("startup:enter-app"),
  openInstaller: () => ipcRenderer.send("startup:open-installer"),
  quit: () => ipcRenderer.send("startup:quit"),
});
