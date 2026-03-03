import { NextResponse } from "next/server";
import { jobsStore } from "@/lib/data-store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const job = jobsStore.getById(id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    return NextResponse.json(job);
  } catch (e) {
    console.error("GET /api/jobs/[id]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load job" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const patch = await request.json();
    const updated = jobsStore.update(id, patch);
    if (!updated) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    return NextResponse.json(updated);
  } catch (e) {
    console.error("PATCH /api/jobs/[id]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to update job" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const job = jobsStore.getById(id);
    if (!job) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }
    jobsStore.remove(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("DELETE /api/jobs/[id]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to delete job" },
      { status: 500 }
    );
  }
}
