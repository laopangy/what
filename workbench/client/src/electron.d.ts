export type StartupItemStatus = "pending" | "running" | "ok" | "warn" | "error";

export interface StartupItem {
  id: string;
  label: string;
  status: StartupItemStatus;
  detail: string;
}

export interface StartupState {
  percent: number;
  stage: string;
  title: string;
  detail: string;
  error: { message: string; items: string[] } | null;
  environment: StartupItem[];
  services: StartupItem[];
  elapsedMs: number;
  logs: string[];
  logPath?: string;
}

export interface StartupApi {
  getState: () => Promise<StartupState | null>;
  onProgress: (callback: (state: StartupState) => void) => () => void;
  onLogPath: (callback: (logPath: string) => void) => () => void;
  retry: () => void;
  openInstaller: () => void;
  quit: () => void;
}

declare global {
  interface Window {
    electronAPI?: {
      platform: string;
      isElectron: boolean;
      getVersion: () => string;
      minimizeWindow: () => void;
      toggleMaximizeWindow: () => void;
      closeWindow: () => void;
      notifyRendererReady: () => void;
    };
    startupAPI?: StartupApi;
  }
}
