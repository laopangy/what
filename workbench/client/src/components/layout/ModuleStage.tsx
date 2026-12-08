import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { useLocation } from "react-router-dom";

export type ModuleId = "music" | "journal" | "tools" | "fitness" | "outdoor";

const BASE_URLS: Record<ModuleId, string> = {
  music: "http://localhost:5173/?embedded=1",
  journal: "http://localhost:5175/embed/journal",
  tools: "http://localhost:5175/",
  fitness: "http://localhost:5176/",
  outdoor: "http://localhost:5177/",
};

const TOOL_PAGES = new Map([
  ["timer", "/timer"],
  ["timer-history", "/timer/history"],
  ["beads", "/beads"],
  ["pet", "/pet"],
  ["yunxiao", "/yunxiao"],
]);

function moduleUrl(id: ModuleId, search: string) {
  const params = new URLSearchParams(search);
  if (id === "music") {
    const view = params.get("view");
    const query = params.get("query");
    const target = view === "settings" ? "/settings" : query ? `/search?query=${encodeURIComponent(query)}` : "/";
    return `http://localhost:5173${target}${target.includes("?") ? "&" : "?"}embedded=1`;
  }
  if (id === "tools") {
    const page = TOOL_PAGES.get(params.get("page") ?? "") ?? "/";
    return `http://localhost:5175${page}`;
  }
  return BASE_URLS[id];
}

export function moduleIdFromPath(pathname: string): ModuleId | null {
  if (pathname.startsWith("/music")) return "music";
  if (pathname.startsWith("/journal")) return "journal";
  if (pathname.startsWith("/tools")) return "tools";
  if (pathname.startsWith("/fitness")) return "fitness";
  if (pathname.startsWith("/outdoor")) return "outdoor";
  return null;
}

type WebviewElement = HTMLElement & { src: string };
type Entry = { wrap: HTMLDivElement; view: WebviewElement; url: string };

export type ModuleStageHandle = { warm: (id: ModuleId) => void };

// 模块 webview 常驻复用：切换模块只改变可见性，不再冷启动整个前端页面
const ModuleStage = forwardRef<ModuleStageHandle, { activeModule: ModuleId | null }>(function ModuleStage({ activeModule }, ref) {
  const location = useLocation();
  const stageRef = useRef<HTMLDivElement>(null);
  const entriesRef = useRef(new Map<ModuleId, Entry>());
  const searchRef = useRef(location.search);
  searchRef.current = location.search;

  const ensure = (id: ModuleId) => {
    const stage = stageRef.current;
    if (!stage) return null;
    const existing = entriesRef.current.get(id);
    if (existing) return existing;

    const wrap = document.createElement("div");
    wrap.className = "module-layer";
    wrap.dataset.active = "false";

    const view = document.createElement("webview") as WebviewElement;
    const url = moduleUrl(id, searchRef.current);
    view.src = url;
    view.style.width = "100%";
    view.style.height = "100%";
    view.style.border = "none";
    view.setAttribute("allowpopups", "");

    wrap.appendChild(view);
    stage.appendChild(wrap);

    const entry = { wrap, view, url };
    entriesRef.current.set(id, entry);
    return entry;
  };

  useImperativeHandle(ref, () => ({ warm: (id) => { ensure(id); } }), []);

  useEffect(() => {
    for (const [id, entry] of entriesRef.current) {
      entry.wrap.dataset.active = String(id === activeModule);
    }
    if (!activeModule) return;
    const entry = ensure(activeModule);
    if (!entry) return;
    const url = moduleUrl(activeModule, location.search);
    if (entry.url !== url) {
      entry.url = url;
      entry.view.src = url;
    }
    entry.wrap.dataset.active = "true";
  }, [activeModule, location.search]);

  useEffect(() => () => {
    for (const entry of entriesRef.current.values()) entry.wrap.remove();
    entriesRef.current.clear();
  }, []);

  return <div ref={stageRef} className="absolute inset-0 overflow-hidden" />;
});

export default ModuleStage;
