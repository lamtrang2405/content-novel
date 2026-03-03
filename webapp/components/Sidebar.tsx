"use client";
import { useStore } from "@/lib/store";
import { LayoutDashboard, Settings, ScrollText, Zap, ExternalLink } from "lucide-react";
import Link from "next/link";

const navItems = [
  { id: "dashboard" as const, label: "Dashboard", icon: LayoutDashboard },
  { id: "settings" as const,  label: "Settings",  icon: Settings },
  { id: "logs" as const,      label: "Logs",       icon: ScrollText },
];

export default function Sidebar() {
  const { activeTab, setTab, jobs } = useStore();
  const running = jobs.filter((j) => j.status === "running").length;
  const done    = jobs.filter((j) => j.status === "done").length;

  return (
    <aside className="w-56 min-h-screen flex flex-col" style={{ background: "#0d0d1f", borderRight: "1px solid #1e293b" }}>
      {/* Logo */}
      <div className="px-5 py-6 flex items-center gap-2">
        <Zap size={22} className="text-rose-500" />
        <span className="font-bold text-sm leading-tight text-slate-100">
          Novel<br />
          <span className="text-rose-500">Automation</span>
        </span>
      </div>

      {/* Stats */}
      <div className="mx-4 mb-4 rounded-lg p-3" style={{ background: "#16213e" }}>
        <div className="text-xs text-slate-400 mb-2">Pipeline Status</div>
        <div className="flex justify-between text-xs">
          <span className="text-slate-300">{jobs.length} jobs</span>
          {running > 0 && <span className="text-yellow-400">{running} running</span>}
          {done > 0    && <span className="text-emerald-400">{done} done</span>}
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3">
        {navItems.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg mb-1 text-sm font-medium cursor-pointer relative overflow-hidden
                transition-colors duration-200
                ${isActive
                  ? "bg-rose-600/20 text-rose-400 border border-rose-600/30 anim-nav-active"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent"
                }`}
            >
              <Icon size={16} className={`transition-transform duration-200 ${isActive ? "scale-110" : ""}`} />
              {label}
              {isActive && (
                <span className="ml-auto w-1.5 h-1.5 rounded-full bg-rose-500 anim-stat-pop" />
              )}
            </button>
          );
        })}
      </nav>

      {/* CMS link */}
      <div className="px-3 pb-2">
        <Link
          href="/cms"
          className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-500 hover:text-violet-400 hover:bg-white/5 border border-transparent transition-colors"
        >
          <ExternalLink size={14} />
          CMS — Data Manager
        </Link>
      </div>

      {/* Footer */}
      <div className="px-5 py-4 text-xs text-slate-600">
        v1.0 · DeepSeek + Grok + AI33
      </div>
    </aside>
  );
}
