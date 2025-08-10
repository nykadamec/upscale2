"use client";

import { pad2 } from "./helpers";

export type LogEntry = Record<string, unknown>;

export function createLogFilename(params: {
  outputWidth: number;
  outputHeight: number;
  date?: Date;
}): string {
  const ts = params.date ?? new Date();
  const timeStamp = `${pad2(ts.getHours())}_${pad2(ts.getMinutes())}_${pad2(ts.getSeconds())}`;
  const id = `${params.outputWidth}x${params.outputHeight}`;
  return `[${id}] - ${timeStamp}.log`;
}

export async function flushLogs(filename: string, entries: LogEntry[]): Promise<void> {
  if (!filename || entries.length === 0) return;
  try {
    await fetch("/api/logs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ filename, entries: entries.map((e) => JSON.stringify(e)) }),
    });
  } catch {
    // swallow network errors
  }
}


