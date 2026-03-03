import { NextResponse } from "next/server";
import { settingsStore } from "@/lib/data-store";
import type { AppSettings } from "@/lib/store";

export async function GET() {
  try {
    const settings = settingsStore.get();
    return NextResponse.json(settings);
  } catch (e) {
    console.error("GET /api/settings", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load settings" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const patch = (await request.json()) as Partial<AppSettings>;
    const updated = settingsStore.update(patch);
    return NextResponse.json(updated);
  } catch (e) {
    console.error("PATCH /api/settings", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to update settings" },
      { status: 500 }
    );
  }
}
