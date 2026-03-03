/**
 * Unified LLM router — DeepSeek / Gemini / OpenAI
 * All providers use the same OpenAI-compatible chat format except Gemini.
 * Returns the raw assistant text string.
 */

import { AppSettings } from "./store";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// ─── DeepSeek ────────────────────────────────────────────────────────────────

async function callDeepSeek(
  messages: ChatMessage[],
  settings: AppSettings
): Promise<string> {
  const res = await fetch("https://api.deepseek.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.deepseekKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: settings.deepseekModel || "deepseek-chat",
      messages,
      temperature: 0.85,
      max_tokens: 4096,
    }),
  });
  if (!res.ok) throw new Error(`DeepSeek ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices[0].message.content as string;
}

// ─── OpenAI ──────────────────────────────────────────────────────────────────

async function callOpenAI(
  messages: ChatMessage[],
  settings: AppSettings
): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${settings.openaiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: settings.openaiModel || "gpt-4o-mini",
      messages,
      temperature: 0.85,
      max_tokens: 4096,
    }),
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices[0].message.content as string;
}

// ─── Gemini ──────────────────────────────────────────────────────────────────

async function callGemini(
  messages: ChatMessage[],
  settings: AppSettings
): Promise<string> {
  const model = settings.geminiModel || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${settings.geminiKey}`;

  // Convert OpenAI-format messages to Gemini format
  const systemMsg = messages.find((m) => m.role === "system");
  const userMsgs  = messages.filter((m) => m.role !== "system");

  const contents = userMsgs.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  const body: Record<string, unknown> = {
    contents,
    generationConfig: { temperature: 0.85, maxOutputTokens: 4096 },
  };

  if (systemMsg) {
    body.systemInstruction = { parts: [{ text: systemMsg.content }] };
  }

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.candidates[0].content.parts[0].text as string;
}

// ─── Router ──────────────────────────────────────────────────────────────────

export async function callLLM(
  messages: ChatMessage[],
  settings: AppSettings
): Promise<string> {
  switch (settings.scriptProvider) {
    case "gemini":
      return callGemini(messages, settings);
    case "openai":
      return callOpenAI(messages, settings);
    case "deepseek":
    default:
      return callDeepSeek(messages, settings);
  }
}

// ─── JSON parser helper ───────────────────────────────────────────────────────

export function parseJsonSafe(raw: string): unknown {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/m, "")
    .replace(/```\s*$/m, "")
    .trim();
  return JSON.parse(cleaned);
}

// ─── Key validator ────────────────────────────────────────────────────────────

export function getActiveKey(settings: AppSettings): string {
  switch (settings.scriptProvider) {
    case "gemini":  return settings.geminiKey;
    case "openai":  return settings.openaiKey;
    default:        return settings.deepseekKey;
  }
}
