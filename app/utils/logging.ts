"use client";

import { pad2 } from "./helpers";

export type LogEntry = Record<string, unknown>;

export function createLogFilename(params: {
  outputWidth: number;
  outputHeight: number;
  date?: Date;
}): string {
  // Legacy filename pattern [resolution] - time.log is disabled
  return "";
}

export async function flushLogs(filename: string, entries: LogEntry[]): Promise<void> {
  // Disable legacy log writing
  return;
}


