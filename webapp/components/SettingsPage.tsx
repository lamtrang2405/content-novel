"use client";
import { useStore, ScriptProvider, AppSettings } from "@/lib/store";
import { Save, Eye, EyeOff, CheckCircle2, ExternalLink } from "lucide-react";
import { useState } from "react";
import toast from "react-hot-toast";

// ─── Secret input with show/hide toggle ──────────────────────────────────────
function SecretInput({
  value, onChange, placeholder, id,
}: {
  value: string; onChange: (v: string) => void; placeholder: string; id?: string;
}) {
  const [show, setShow] = useState(false);
  const filled = value.trim().length > 0;
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 pr-20 outline-none focus:ring-2 focus:ring-rose-500/50 transition-all"
        style={{
          background: "#0a0a14",
          border: `1px solid ${filled ? "#10b981" : "#334155"}`,
        }}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
        {filled && <CheckCircle2 size={13} className="text-emerald-500" />}
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          className="text-slate-500 hover:text-slate-300 cursor-pointer p-0.5"
        >
          {show ? <EyeOff size={14} /> : <Eye size={14} />}
        </button>
      </div>
    </div>
  );
}

// ─── Provider selection card ──────────────────────────────────────────────────
function ProviderCard({
  label, icon, color, selected, onClick,
}: {
  id: string; label: string; icon: string; color: string;
  selected: boolean; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 flex flex-col items-center gap-2 py-3 px-4 rounded-xl border-2 cursor-pointer text-center
        transition-all duration-200 hover:scale-105 active:scale-95 btn-ripple
        ${selected
          ? "border-rose-500 bg-rose-500/10 scale-105 shadow-lg shadow-rose-900/30"
          : "border-slate-700 bg-transparent hover:border-slate-500"
        }`}
    >
      <span className="text-2xl">{icon}</span>
      <span className={`text-xs font-bold ${selected ? "text-rose-400" : "text-slate-400"}`}>
        {label}
      </span>
      {selected && (
        <span className="text-xs px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">ACTIVE</span>
      )}
    </button>
  );
}

// ─── Section wrapper ──────────────────────────────────────────────────────────
function Section({
  step, title, subtitle, color, children,
}: {
  step: string; title: string; subtitle: string; color: string; children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl overflow-hidden anim-card" style={{ border: "1px solid #1e293b" }}>
      <div className="px-5 py-4 flex items-start gap-3" style={{ background: "#16213e" }}>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black text-white shrink-0 ${color}`}>
          {step}
        </div>
        <div>
          <h2 className="text-sm font-bold text-slate-100">{title}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
      </div>
      <div className="px-5 py-5 space-y-4" style={{ background: "#12121f" }}>
        {children}
      </div>
    </section>
  );
}

function FieldRow({
  label, hint, url, children,
}: {
  label: string; hint?: string; url?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <label className="text-xs font-semibold text-slate-300">{label}</label>
        {url && (
          <a href={url} target="_blank" rel="noreferrer"
            className="flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 transition-colors">
            Get API key <ExternalLink size={10} />
          </a>
        )}
      </div>
      {children}
      {hint && <p className="text-xs text-slate-600 mt-1">{hint}</p>}
    </div>
  );
}

// ─── Main Settings Page ───────────────────────────────────────────────────────
export default function SettingsPage() {
  const { settings, setSettings } = useStore();
  const [local, setLocal] = useState({ ...settings });

  const upd = (key: keyof typeof local, val: string | number | boolean) =>
    setLocal((s) => ({ ...s, [key]: val }));

  const handleSave = () => {
    setSettings(local);
    toast.success("Settings saved!");
  };

  const PROVIDERS: { id: ScriptProvider; label: string; icon: string; color: string }[] = [
    { id: "deepseek", label: "DeepSeek", icon: "🔵", color: "bg-blue-600" },
    { id: "gemini",   label: "Gemini",   icon: "🟣", color: "bg-violet-600" },
    { id: "openai",   label: "OpenAI",   icon: "🟢", color: "bg-emerald-600" },
  ];

  return (
    <div className="flex-1 overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-5" style={{ borderBottom: "1px solid #1e293b" }}>
        <h1 className="text-xl font-bold text-slate-100">API Settings</h1>
        <p className="text-xs text-slate-500 mt-1">
          Configure your API keys for each pipeline step. Keys are saved in your browser.
        </p>
      </div>

      <div className="px-6 py-6 max-w-2xl space-y-5 stagger">

        {/* ── STEP 1: Script AI ──────────────────────────────────────────── */}
        <Section
          step="1"
          title="Script AI — Story & Chapter Generation"
          subtitle="Writes story outline, characters, and all scene JSON. Pick ONE provider."
          color="bg-blue-600"
        >
          {/* Provider selector */}
          <div>
            <p className="text-xs font-semibold text-slate-400 mb-2">Choose your provider:</p>
            <div className="flex gap-3">
              {PROVIDERS.map((p) => (
                <ProviderCard
                  key={p.id}
                  {...p}
                  selected={local.scriptProvider === p.id}
                  onClick={() => upd("scriptProvider", p.id)}
                />
              ))}
            </div>
          </div>

          {/* DeepSeek fields */}
          {local.scriptProvider === "deepseek" && (
            <div className="space-y-3 pt-1">
              <FieldRow
                label="DeepSeek API Key"
                url="https://platform.deepseek.com/api_keys"
                hint="Starts with sk-..."
              >
                <SecretInput
                  id="deepseekKey"
                  value={local.deepseekKey}
                  onChange={(v) => upd("deepseekKey", v)}
                  placeholder="sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                />
              </FieldRow>
              <FieldRow label="Model">
                <select
                  className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  value={local.deepseekModel}
                  onChange={(e) => upd("deepseekModel", e.target.value)}
                >
                  <option value="deepseek-chat">deepseek-chat (fast, cheap ✓ recommended)</option>
                  <option value="deepseek-reasoner">deepseek-reasoner (slower, more creative)</option>
                </select>
              </FieldRow>
            </div>
          )}

          {/* Gemini fields */}
          {local.scriptProvider === "gemini" && (
            <div className="space-y-3 pt-1">
              <FieldRow
                label="Google Gemini API Key"
                url="https://aistudio.google.com/app/apikey"
                hint="Get it free from Google AI Studio"
              >
                <SecretInput
                  id="geminiKey"
                  value={local.geminiKey}
                  onChange={(v) => upd("geminiKey", v)}
                  placeholder="AIzaSy..."
                />
              </FieldRow>
              <FieldRow label="Model">
                <select
                  className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  value={local.geminiModel}
                  onChange={(e) => upd("geminiModel", e.target.value)}
                >
                  <option value="gemini-2.0-flash">gemini-2.0-flash (fastest, free tier ✓ recommended)</option>
                  <option value="gemini-2.0-flash-thinking-exp">gemini-2.0-flash-thinking-exp (reasoning)</option>
                  <option value="gemini-1.5-pro">gemini-1.5-pro (long context)</option>
                  <option value="gemini-1.5-flash">gemini-1.5-flash (fast)</option>
                </select>
              </FieldRow>
            </div>
          )}

          {/* OpenAI fields */}
          {local.scriptProvider === "openai" && (
            <div className="space-y-3 pt-1">
              <FieldRow
                label="OpenAI API Key"
                url="https://platform.openai.com/api-keys"
                hint="Starts with sk-proj-..."
              >
                <SecretInput
                  id="openaiKey"
                  value={local.openaiKey}
                  onChange={(v) => upd("openaiKey", v)}
                  placeholder="sk-proj-..."
                />
              </FieldRow>
              <FieldRow label="Model">
                <select
                  className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  value={local.openaiModel}
                  onChange={(e) => upd("openaiModel", e.target.value)}
                >
                  <option value="gpt-4o-mini">gpt-4o-mini (cheapest ✓ recommended)</option>
                  <option value="gpt-4o">gpt-4o (best quality)</option>
                  <option value="gpt-4-turbo">gpt-4-turbo</option>
                  <option value="gpt-3.5-turbo">gpt-3.5-turbo (very cheap)</option>
                </select>
              </FieldRow>
            </div>
          )}
        </Section>

        {/* ── STEP 2: Image AI ───────────────────────────────────────────── */}
        <Section
          step="2"
          title="Image AI — Scene & Thumbnail Generation"
          subtitle="Generates one 9:16 cinematic image per scene. Pick ONE provider."
          color="bg-violet-600"
        >
          {/* Provider selector */}
          <div>
            <p className="text-xs font-semibold text-slate-400 mb-2">Choose your image provider:</p>
            <div className="flex gap-3">
              {([
                { id: "gemini", label: "Gemini Imagen", icon: "🟣", color: "bg-violet-600" },
                { id: "grok",   label: "Grok (xAI)",    icon: "⚡",  color: "bg-blue-600" },
              ] as { id: AppSettings["imageProvider"]; label: string; icon: string; color: string }[]).map((p) => (
                <ProviderCard
                  key={p.id}
                  {...p}
                  selected={local.imageProvider === p.id}
                  onClick={() => upd("imageProvider", p.id)}
                />
              ))}
            </div>
          </div>

          {/* Gemini Imagen fields */}
          {local.imageProvider === "gemini" && (
            <div className="space-y-3 pt-1">
              <FieldRow
                label="Google Gemini API Key"
                url="https://aistudio.google.com/app/apikey"
                hint="Same key as Script AI if you use Gemini for both"
              >
                <SecretInput
                  id="geminiKeyImage"
                  value={local.geminiKey}
                  onChange={(v) => upd("geminiKey", v)}
                  placeholder="AIzaSy..."
                />
              </FieldRow>
              <FieldRow label="Image Model" hint="Imagen 3 produces the best quality. gemini-2.0-flash-exp can also generate images.">
                <select
                  className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  value={local.geminiImageModel}
                  onChange={(e) => upd("geminiImageModel", e.target.value)}
                >
                  <option value="imagen-3.0-generate-002">imagen-3.0-generate-002 (best quality ✓ recommended)</option>
                  <option value="imagen-3.0-fast-generate-001">imagen-3.0-fast-generate-001 (faster, slightly lower quality)</option>
                </select>
              </FieldRow>
              <div className="rounded-lg px-3 py-2.5 text-xs text-slate-400" style={{ background: "#0f0f1a", border: "1px solid #1e3a5f" }}>
                🟣 Imagen 3 requires the <strong>Gemini API</strong> key (same as your script key). Images are returned as base64 data URLs. Imagen 3 access may require a paid Google AI plan.
              </div>
            </div>
          )}

          {/* Grok fields */}
          {local.imageProvider === "grok" && (
            <div className="space-y-3 pt-1">
              <FieldRow
                label="Grok API Key"
                url="https://console.x.ai"
                hint="Starts with xai-..."
              >
                <SecretInput
                  id="grokKey"
                  value={local.grokKey}
                  onChange={(v) => upd("grokKey", v)}
                  placeholder="xai-..."
                />
              </FieldRow>
              <FieldRow label="Model" hint="grok-2-image-1212 is the current Grok image model">
                <select
                  className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none"
                  style={{ background: "#0a0a14", border: "1px solid #334155" }}
                  value={local.grokModel}
                  onChange={(e) => upd("grokModel", e.target.value)}
                >
                  <option value="grok-2-image-1212">grok-2-image-1212</option>
                </select>
              </FieldRow>
              <div className="rounded-lg px-3 py-2.5 text-xs text-slate-400" style={{ background: "#0f0f1a", border: "1px solid #1e3a5f" }}>
                ⚡ If Grok key is empty, Step 2 is skipped and Step 4 will use placeholder images. You can add the key later and re-run.
              </div>
            </div>
          )}
        </Section>

        {/* ── STEP 3: AI33 Pro Audio ──────────────────────────────────────── */}
        <Section
          step="3"
          title="Audio AI — AI33 Pro"
          subtitle="Text-to-speech voiceover + background music for each scene."
          color="bg-orange-600"
        >
          <FieldRow
            label="AI33 Pro API Key"
            url="https://ai33.pro"
            hint="Get it from AI33 Pro dashboard"
          >
            <SecretInput
              id="ai33Key"
              value={local.ai33Key}
              onChange={(v) => upd("ai33Key", v)}
              placeholder="ai33-..."
            />
          </FieldRow>
          <FieldRow label="Narrator Voice">
            {/* Group selector tabs */}
            <div className="flex gap-2 mb-2">
              {[
                { lang: "vi", flag: "🇻🇳", label: "Tiếng Việt" },
                { lang: "en-us", flag: "🇺🇸", label: "US English" },
                { lang: "en-gb", flag: "🇬🇧", label: "UK English" },
              ].map(({ lang, flag, label }) => {
                const active = local.ai33Language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      upd("ai33Language", lang);
                      // auto-select first voice of that group
                      const defaults: Record<string, string> = {
                        "vi": "vi-female-01",
                        "en-us": "en-us-female-01",
                        "en-gb": "en-gb-female-01",
                      };
                      upd("ai33Voice", defaults[lang]);
                    }}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-all border ${
                      active
                        ? "bg-orange-600/20 border-orange-500 text-orange-300"
                        : "bg-transparent border-slate-700 text-slate-400 hover:border-slate-500"
                    }`}
                  >
                    <span>{flag}</span> {label}
                  </button>
                );
              })}
            </div>

            <select
              className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none"
              style={{ background: "#0a0a14", border: "1px solid #334155" }}
              value={local.ai33Voice}
              onChange={(e) => upd("ai33Voice", e.target.value)}
            >
              {/* Vietnamese */}
              {local.ai33Language === "vi" && (
                <>
                  <option value="vi-female-01">🇻🇳 Nữ — Giọng miền Nam nhẹ nhàng (vi-female-01)</option>
                  <option value="vi-female-02">🇻🇳 Nữ — Giọng miền Bắc rõ ràng (vi-female-02)</option>
                  <option value="vi-male-01">🇻🇳 Nam — Giọng trầm ấm (vi-male-01)</option>
                  <option value="vi-male-02">🇻🇳 Nam — Giọng trẻ năng động (vi-male-02)</option>
                </>
              )}
              {/* US English */}
              {local.ai33Language === "en-us" && (
                <>
                  <option value="en-us-female-01">🇺🇸 Female — Warm &amp; Smooth (en-us-female-01)</option>
                  <option value="en-us-female-02">🇺🇸 Female — Bright &amp; Energetic (en-us-female-02)</option>
                  <option value="en-us-female-03">🇺🇸 Female — Deep &amp; Dramatic (en-us-female-03)</option>
                  <option value="en-us-male-01">🇺🇸 Male — Deep &amp; Authoritative (en-us-male-01)</option>
                  <option value="en-us-male-02">🇺🇸 Male — Friendly &amp; Casual (en-us-male-02)</option>
                </>
              )}
              {/* UK English */}
              {local.ai33Language === "en-gb" && (
                <>
                  <option value="en-gb-female-01">🇬🇧 Female — Classic RP, Elegant (en-gb-female-01)</option>
                  <option value="en-gb-female-02">🇬🇧 Female — Soft Southern British (en-gb-female-02)</option>
                  <option value="en-gb-male-01">🇬🇧 Male — Rich &amp; Authoritative (en-gb-male-01)</option>
                  <option value="en-gb-male-02">🇬🇧 Male — Young &amp; Conversational (en-gb-male-02)</option>
                </>
              )}
            </select>
          </FieldRow>
          <div className="rounded-lg px-3 py-2.5 text-xs text-slate-400" style={{ background: "#0f0f1a", border: "1px solid #1e3a5f" }}>
            💡 If AI33 key is empty, audio is skipped and final video will have no voice (subtitle only).
          </div>
        </Section>

        {/* ── STEP 4 & 5: FFmpeg (auto) ──────────────────────────────────── */}
        <Section
          step="4–5"
          title="Video Render — FFmpeg (local, no API key needed)"
          subtitle="Runs on your server. Converts images → animated clips → final MP4 with burned subtitles."
          color="bg-emerald-600"
        >
          <div className="rounded-lg px-4 py-3 text-sm text-slate-300 space-y-1" style={{ background: "#0f0f1a", border: "1px solid #1e293b" }}>
            <p>✅ No API key required — FFmpeg runs locally</p>
            <p className="text-slate-500 text-xs">Make sure FFmpeg is installed and in your system PATH.</p>
            <a
              href="https://ffmpeg.org/download.html"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 mt-1"
            >
              Download FFmpeg <ExternalLink size={10} />
            </a>
          </div>
        </Section>

        {/* ── Pipeline options ────────────────────────────────────────────── */}
        <section className="rounded-2xl px-5 py-5 space-y-4" style={{ background: "#16213e", border: "1px solid #1e293b" }}>
          <h2 className="text-sm font-bold text-slate-300">Pipeline Options</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1.5">
                Scenes per Chapter
              </label>
              <input
                type="number" min={2} max={12}
                className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                style={{ background: "#0a0a14", border: "1px solid #334155" }}
                value={local.maxScenes}
                onChange={(e) => upd("maxScenes", parseInt(e.target.value) || 6)}
              />
              <p className="text-xs text-slate-600 mt-1">Recommended: 4–8</p>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-400 block mb-1.5">
                Parallel Image Calls
              </label>
              <input
                type="number" min={1} max={10}
                className="w-full rounded-lg px-3 py-2.5 text-sm text-slate-100 outline-none focus:ring-2 focus:ring-rose-500/50"
                style={{ background: "#0a0a14", border: "1px solid #334155" }}
                value={local.concurrency}
                onChange={(e) => upd("concurrency", parseInt(e.target.value) || 3)}
              />
              <p className="text-xs text-slate-600 mt-1">Higher = faster but more API load</p>
            </div>
          </div>
        </section>

        {/* ── Save button ─────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-slate-600">API keys are stored only in your browser (localStorage).</p>
          <button
            onClick={handleSave}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer btn-ripple transition-all duration-200 hover:scale-105 hover:shadow-xl hover:shadow-rose-900/40 active:scale-95 shadow-lg shadow-rose-900/30"
          >
            <Save size={15} /> Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
