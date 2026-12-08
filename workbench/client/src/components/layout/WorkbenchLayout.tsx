import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen, ChevronRight, Dumbbell, Home, Mountain, Music, Radio, RefreshCw, Search, Settings, Sparkles, Wrench } from "lucide-react";
import DesktopPetLayer from "../pet/DesktopPetLayer";
import WindowTitleBar from "./WindowTitleBar";
import ModuleStage, { moduleIdFromPath, type ModuleId, type ModuleStageHandle } from "./ModuleStage";

const modules = [
  { name: "AI 对话", icon: Home, path: "/" },
  { name: "音乐", icon: Radio, path: "/music", module: "music" as ModuleId },
  { name: "随手记", icon: BookOpen, path: "/journal", module: "journal" as ModuleId },
  { name: "户外", icon: Mountain, path: "/outdoor", module: "outdoor" as ModuleId },
  { name: "肌肉大", icon: Dumbbell, path: "/fitness", module: "fitness" as ModuleId },
  { name: "工具", icon: Wrench, path: "/tools", module: "tools" as ModuleId },
];

export default function WorkbenchLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [search, setSearch] = useState("");
  const stageRef = useRef<ModuleStageHandle>(null);
  const activeModule = moduleIdFromPath(location.pathname);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const query = search.trim();
    if (query) navigate(`/music?query=${encodeURIComponent(query)}`);
  };

  return (
    <div className="qq-shell h-screen min-h-[560px] overflow-hidden bg-bg text-text">
      <aside className="qq-rail vibrancy fixed inset-y-0 left-0 z-40 w-[78px] flex flex-col items-center border-r border-white/[0.06]">
        <button onClick={() => navigate("/")} className="smooth relative mt-4 mb-4 w-9 h-9 rounded-full bg-white/[0.10] text-white text-[11px] font-semibold ring-1 ring-inset ring-white/15 hover:bg-white/[0.16]" title="返回主页">
          潘<span className="absolute right-0 bottom-0 w-2.5 h-2.5 rounded-full bg-accent ring-2 ring-[#232327]" />
        </button>
        <nav className="flex flex-col items-center gap-1.5" aria-label="工作台模块">
          {modules.map((module, index) => (
            <NavLink key={`${module.name}-${index}`} to={module.path} end={module.path === "/"} aria-label={module.name} title={module.name}
              onMouseEnter={() => module.module && stageRef.current?.warm(module.module)}
              className={({ isActive }) => `qq-rail-link group relative w-12 h-12 rounded-xl flex items-center justify-center smooth ${
                isActive
                  ? "bg-white/[0.10] text-white ring-1 ring-inset ring-white/10"
                  : "text-white/55 hover:text-white hover:bg-white/[0.06]"
              }`}>
              <module.icon className="w-[19px] h-[19px]" strokeWidth={1.6} />
              <span className="pointer-events-none absolute left-[58px] z-50 whitespace-nowrap rounded-md border border-white/10 bg-[#2c2c2e]/95 px-2 py-1 text-[11px] text-white/90 opacity-0 translate-x-1 shadow-xl backdrop-blur-xl group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200">{module.name}</span>
            </NavLink>
          ))}
        </nav>
        <button onClick={() => navigate("/music?view=settings")} className="smooth mt-auto mb-4 w-10 h-10 rounded-xl flex items-center justify-center text-white/45 hover:text-white hover:bg-white/[0.06]" title="设置">
          <Settings className="w-[18px] h-[18px]" strokeWidth={1.6} />
        </button>
      </aside>

      <section className="ml-[78px] h-full relative overflow-hidden">
        <header className="absolute inset-x-0 top-0 z-30 h-14 flex items-center gap-1 px-5 pr-36 text-white/55 bg-gradient-to-b from-black/25 via-black/10 to-transparent [-webkit-app-region:drag]">
          <div className="flex items-center gap-0.5 [-webkit-app-region:no-drag]">
            <button onClick={() => navigate(-1)} className="qq-top-button" title="返回"><ArrowLeft className="w-[18px] h-[18px]" /></button>
            <button onClick={() => navigate(1)} className="qq-top-button" title="前进"><ChevronRight className="w-[19px] h-[19px]" /></button>
            <button onClick={() => window.location.reload()} className="qq-top-button" title="刷新"><RefreshCw className="w-[16px] h-[16px]" /></button>
          </div>
          <form onSubmit={submitSearch} className="smooth ml-3 w-[min(36vw,480px)] h-8 rounded-lg bg-white/[0.06] hover:bg-white/[0.08] focus-within:bg-white/[0.10] ring-1 ring-inset ring-white/[0.06] focus-within:ring-accent/40 flex items-center gap-2 px-2.5 [-webkit-app-region:no-drag]">
            <button type="submit" aria-label="搜索" title="搜索" className="smooth text-white/40 hover:text-white/75"><Search className="w-3.5 h-3.5" /></button>
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索音乐" className="min-w-0 flex-1 bg-transparent outline-none text-[12px] text-white/85 placeholder:text-white/35" />
          </form>
          <div className="ml-4 hidden lg:flex items-center gap-2.5 text-[11px] text-white/55 [-webkit-app-region:no-drag]">
            <span className="w-7 h-7 rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/10 flex items-center justify-center"><Music className="w-3.5 h-3.5 text-accent-dim" /></span>
            <span className="w-7 h-7 rounded-full bg-white/[0.06] ring-1 ring-inset ring-white/10 flex items-center justify-center"><Sparkles className="w-3.5 h-3.5 text-accent-dim" /></span>
            <button onClick={() => navigate("/music?view=settings")} className="smooth hover:text-white">账号与服务</button>
          </div>
          <WindowTitleBar />
        </header>
        <main className="h-full overflow-hidden pt-14">
          <div className="relative h-full">
            <div className={activeModule ? "invisible h-full" : "page-enter h-full"}>{children}</div>
            <ModuleStage ref={stageRef} activeModule={activeModule} />
          </div>
        </main>
        <DesktopPetLayer />
      </section>
    </div>
  );
}
