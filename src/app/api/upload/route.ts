import { NextResponse } from "next/server";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { put } from "@vercel/blob";
import { getViewer } from "@/lib/access";

const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

export async function POST(req: Request) {
  // Stream graphics for the overlay editor, from admins and course users.
  // Course uploads go under their course id so each course's files are easy
  // to find.
  const viewer = await getViewer();
  if (!viewer || (viewer.role !== "admin" && !viewer.courseId)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const prefix = viewer.role === "admin" ? "stream-overlays/admin" : `stream-overlays/${viewer.courseId}`;

  const formData = await req.formData();
  const file = formData.get("file") as File | null;

  if (!file) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return NextResponse.json(
      { error: "Invalid file type. Please upload a PNG, JPG, or WebP image." },
      { status: 400 }
    );
  }

  if (file.size > MAX_SIZE) {
    return NextResponse.json(
      { error: "File too large. Maximum size is 10MB." },
      { status: 400 }
    );
  }

  // Local development with no Blob token: keep test images on this machine
  // instead of in the real Blob store. DEV_UPLOAD_BASE_URL is the address
  // other local services (a ForeCloud in Docker) can fetch them from.
  if (!process.env.BLOB_READ_WRITE_TOKEN && process.env.NODE_ENV !== "production") {
    const name = `${Date.now()}-${safeName(file.name)}`;
    const dir = join(process.cwd(), "public", "dev-uploads", prefix);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, name), Buffer.from(await file.arrayBuffer()));
    const base = process.env.DEV_UPLOAD_BASE_URL ?? new URL(req.url).origin;
    return NextResponse.json({ url: `${base}/dev-uploads/${prefix}/${name}` });
  }

  try {
    const blob = await put(`${prefix}/${Date.now()}-${safeName(file.name)}`, file, {
      access: "public",
    });

    return NextResponse.json({ url: blob.url });
  } catch (e) {
    console.error("Upload error:", e);
    return NextResponse.json(
      { error: "Failed to upload file. Please try again." },
      { status: 500 }
    );
  }
}

const safeName = (name: string) => name.replace(/[^\w.-]/g, "_").slice(-120);
