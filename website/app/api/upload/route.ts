import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File;

    if (!file) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const uploadsDir = path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    const fileExtension = path.extname(file.name) || ".png";
    const filename = `${Date.now()}_${Math.random().toString(36).substring(2, 9)}${fileExtension}`;
    const filePath = path.join(uploadsDir, filename);

    // Write file to filesystem
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    await fs.promises.writeFile(filePath, buffer);

    // Return the relative path of the uploaded file
    const relativePath = path.join("uploads", filename).replace(/\\/g, "/");
    return NextResponse.json({ filePath: relativePath });

  } catch (err: any) {
    console.error("Upload error:", err);
    return NextResponse.json({ error: "Server upload error", details: err.message }, { status: 500 });
  }
}
