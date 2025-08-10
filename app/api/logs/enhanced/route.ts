import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";

export async function POST(req: NextRequest) {
  try {
    const { filename, content } = (await req.json()) as { 
      filename: string; 
      content: string; 
    };
    
    if (!filename || !content) {
      return new Response("bad request", { status: 400 });
    }
    
    const logsDir = path.join(process.cwd(), "logs");
    await fs.mkdir(logsDir, { recursive: true });
    const filePath = path.join(logsDir, filename);
    
    // Přepíšeme celý soubor s novým obsahem
    await fs.writeFile(filePath, content, "utf-8");
    
    return new Response("ok", { status: 200 });
  } catch (e) {
    console.error("Enhanced logging error:", e);
    return new Response("error", { status: 500 });
  }
}
