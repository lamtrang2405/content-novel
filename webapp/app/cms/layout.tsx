export default function CmsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen" style={{ background: "#0f0f1a" }}>
      <header
        className="sticky top-0 z-10 flex items-center justify-between px-6 py-3"
        style={{ borderBottom: "1px solid #1e293b", background: "rgba(15,15,26,0.9)", backdropFilter: "blur(8px)" }}
      >
        <div className="flex items-center gap-4">
          <a
            href="/"
            className="text-sm font-medium text-slate-400 hover:text-rose-400 transition-colors"
          >
            ← Back to App
          </a>
          <span className="text-slate-600">|</span>
          <h1 className="text-lg font-bold text-slate-100">CMS — Data Manager</h1>
        </div>
      </header>
      {children}
    </div>
  );
}
