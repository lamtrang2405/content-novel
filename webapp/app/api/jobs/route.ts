import { NextResponse } from "next/server";
import { jobsStore } from "@/lib/data-store";
export async function GET() {
  try {
    const jobs = jobsStore.getAll();
    return NextResponse.json(jobs);
  } catch (e) {
    console.error("GET /api/jobs", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load jobs" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (Array.isArray(body)) {
      const added = jobsStore.addMany(body);
      return NextResponse.json(added);
    }
    const { title, genre, numChapters, hook } = body;
    if (!title || !genre || numChapters == null) {
      return NextResponse.json(
        { error: "Missing required fields: title, genre, numChapters" },
        { status: 400 }
      );
    }
    const job = jobsStore.add({
      title: String(title).trim(),
      genre: String(genre).trim(),
      numChapters: Number(numChapters) || 30,
      hook: hook ? String(hook).trim() : "",
    });
    return NextResponse.json(job);
  } catch (e) {
    console.error("POST /api/jobs", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to create job(s)" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    if (!Array.isArray(body)) {
      return NextResponse.json(
        { error: "Body must be an array of jobs" },
        { status: 400 }
      );
    }
    const replaced = jobsStore.replaceAll(body);
    return NextResponse.json(replaced);
  } catch (e) {
    console.error("PUT /api/jobs", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to replace jobs" },
      { status: 500 }
    );
  }
}
