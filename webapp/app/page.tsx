"use client";
import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Dashboard from "@/components/Dashboard";
import SettingsPage from "@/components/SettingsPage";
import LogsPage from "@/components/LogsPage";
import { useStore } from "@/lib/store";

export default function Home() {
  const activeTab = useStore((s) => s.activeTab);

  // Re-key the page content on tab change so CSS animation replays
  const [renderKey, setRenderKey] = useState(activeTab);
  useEffect(() => { setRenderKey(activeTab); }, [activeTab]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        <div key={renderKey} className="flex-1 flex flex-col overflow-hidden anim-page">
          {activeTab === "dashboard" && <Dashboard />}
          {activeTab === "settings"  && <SettingsPage />}
          {activeTab === "logs"      && <LogsPage />}
        </div>
      </main>
    </div>
  );
}
