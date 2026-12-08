import { useEffect, useState } from "react";
import type { StartupState } from "../../electron";

export default function StartupSplash() {
  const [state, setState] = useState<StartupState | null>(null);
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const api = window.startupAPI;
    if (!api) return;

    let disposed = false;
    let hideTimer = 0;

    const complete = (next: StartupState) => {
      if (disposed) return;
      setState(next);
      setFading(true);
      hideTimer = window.setTimeout(() => {
        if (!disposed) setVisible(false);
      }, 420);
    };

    const handle = (next: StartupState | null) => {
      if (!next || disposed) return;
      if (next.stage === "ready") {
        complete(next);
        return;
      }
      if (next.stage === "ui" || next.stage === "renderer") {
        setFading(false);
        setVisible(true);
        setState(next);
      }
    };

    void api.getState().then((initial) => {
      if (disposed || !initial) return;
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        if (!disposed) window.electronAPI?.notifyRendererReady();
      }));
      handle(initial);
    });

    const unsubscribe = api.onProgress(handle);
    return () => {
      disposed = true;
      window.clearTimeout(hideTimer);
      unsubscribe();
    };
  }, []);

  if (!state || !visible) return null;

  const percent = Math.max(0, Math.min(100, Math.round(state.percent)));

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-[200] grid place-items-center bg-[#0b0b08] transition-opacity duration-300 ${fading ? "opacity-0" : "opacity-100"}`}
    >
      <div className="w-[min(420px,82vw)]">
        <div className="flex items-start justify-between gap-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/[0.14] text-[15px] font-semibold text-accent ring-1 ring-inset ring-accent/30">潘</span>
            <div>
              <p className="text-sm font-semibold text-text">阿潘阿潘潘的工具栈</p>
              <p className="mt-0.5 text-[10px] tracking-[0.14em] text-text-dim">WHAT · 本地工作台</p>
            </div>
          </div>
          <span className="text-2xl font-semibold tabular-nums text-accent">
            {percent}
            <span className="ml-1 text-[11px] font-normal text-text-dim">%</span>
          </span>
        </div>

        <div className="mt-5 h-1 overflow-hidden rounded-full bg-white/[0.08]">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${percent}%` }} />
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-text">{state.title}</p>
            <p className="mt-1 text-[10px] text-text-dim">{state.detail}</p>
          </div>
          <span className="text-[10px] tabular-nums text-text-dim">{(state.elapsedMs / 1000).toFixed(1)}s</span>
        </div>
      </div>
    </div>
  );
}
