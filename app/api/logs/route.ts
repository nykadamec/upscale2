import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export async function POST(req: NextRequest) {
  try {
    const { filename, entries } = (await req.json()) as { filename: string; entries: string[] };
    if (!filename || !Array.isArray(entries) || entries.length === 0) {
      return new Response("bad request", { status: 400 });
    }
    const logsDir = path.join(process.cwd(), "logs");
    await fs.mkdir(logsDir, { recursive: true });
    const filePath = path.join(logsDir, filename);
    const data = entries.map((e) => e + "\n").join("");
    await fs.appendFile(filePath, data, "utf-8");
    return new Response("ok", { status: 200 });
  } catch (e) {
    return new Response("error", { status: 500 });
  }
}


