"use client";

import { pad2 } from "./helpers";

export interface SessionInfo {
  file: string;
  scale: number;
  model: string;
  backend?: string;
  patchSize: number;
  padding: number;
  tiles: number;
  inputSize: { w: number; h: number };
  outputSize: { w: number; h: number };
  startTime: Date;
}

export interface TileInfo {
  kind: "tile-pre" | "tile-post";
  tileNumber: number;
  totalTiles: number;
  progress: number;
  position: { row: number; col: number };
  coordinates: { x: number; y: number; w: number; h: number };
  processingTime?: number;
}

export interface LogEntry {
  timestamp: string;
  level: "INFO" | "DEBUG" | "WARN" | "ERROR";
  message: string;
  data?: Record<string, unknown>;
}

export class EnhancedLogger {
  private entries: LogEntry[] = [];
  private sessionInfo: SessionInfo | null = null;
  private startTime: Date = new Date();
  private tileStartTimes: Map<string, number> = new Map();

  constructor() {
    this.startTime = new Date();
  }

  private formatTimestamp(date: Date = new Date()): string {
    const hours = pad2(date.getHours());
    const minutes = pad2(date.getMinutes());
    const seconds = pad2(date.getSeconds());
    const ms = date.getMilliseconds().toString().padStart(3, '0');
    return `${hours}:${minutes}:${seconds}.${ms}`;
  }

  private addEntry(level: LogEntry["level"], message: string, data?: Record<string, unknown>) {
    this.entries.push({
      timestamp: this.formatTimestamp(),
      level,
      message,
      data
    });
  }

  logSessionStart(sessionInfo: SessionInfo) {
    this.sessionInfo = sessionInfo;
    this.startTime = sessionInfo.startTime;
    
    this.addEntry("INFO", "=".repeat(80));
    this.addEntry("INFO", "UPSCALE SESSION STARTED");
    this.addEntry("INFO", "=".repeat(80));
    this.addEntry("INFO", `File: ${sessionInfo.file}`);
    this.addEntry("INFO", `Input Resolution: ${sessionInfo.inputSize.w}×${sessionInfo.inputSize.h}`);
    this.addEntry("INFO", `Output Resolution: ${sessionInfo.outputSize.w}×${sessionInfo.outputSize.h}`);
    this.addEntry("INFO", `Scale Factor: ${sessionInfo.scale}×`);
    this.addEntry("INFO", `Model: ${sessionInfo.model}`);
    if (sessionInfo.backend) {
      this.addEntry("INFO", `Backend: ${sessionInfo.backend}`);
    }
    this.addEntry("INFO", `Patch Size: ${sessionInfo.patchSize}px`);
    this.addEntry("INFO", `Padding: ${sessionInfo.padding}px`);
    this.addEntry("INFO", `Tiles Configuration: ${sessionInfo.tiles}`);
    this.addEntry("INFO", "-".repeat(80));
  }

  logTileStart(tileInfo: TileInfo) {
    const tileKey = `${tileInfo.position.row}-${tileInfo.position.col}`;
    this.tileStartTimes.set(tileKey, Date.now());
    
    const progressPercent = (tileInfo.progress * 100).toFixed(1);
    this.addEntry("DEBUG", 
      `Processing tile ${tileInfo.tileNumber}/${tileInfo.totalTiles} (${progressPercent}%) ` +
      `at position [${tileInfo.position.row}, ${tileInfo.position.col}]`,
      {
        coordinates: tileInfo.coordinates,
        kind: tileInfo.kind
      }
    );
  }

  logTileComplete(tileInfo: TileInfo) {
    const tileKey = `${tileInfo.position.row}-${tileInfo.position.col}`;
    const startTime = this.tileStartTimes.get(tileKey);
    const processingTime = startTime ? Date.now() - startTime : undefined;
    
    if (processingTime !== undefined) {
      this.tileStartTimes.delete(tileKey);
    }

    const progressPercent = (tileInfo.progress * 100).toFixed(1);
    const timeStr = processingTime ? ` (${processingTime}ms)` : "";
    
    this.addEntry("INFO", 
      `✓ Completed tile ${tileInfo.tileNumber}/${tileInfo.totalTiles} (${progressPercent}%)${timeStr}`,
      {
        coordinates: tileInfo.coordinates,
        processingTime,
        kind: tileInfo.kind
      }
    );
  }

  logProgress(current: number, total: number, message?: string) {
    const percent = ((current / total) * 100).toFixed(1);
    const progressBar = this.createProgressBar(current / total);
    const msg = message || `Progress: ${current}/${total}`;
    
    this.addEntry("INFO", `${msg} ${progressBar} ${percent}%`);
  }

  logSessionComplete(totalTime: number, totalTiles: number) {
    const avgTimePerTile = totalTiles > 0 ? (totalTime / totalTiles).toFixed(0) : "0";
    
    this.addEntry("INFO", "-".repeat(80));
    this.addEntry("INFO", "SESSION COMPLETED SUCCESSFULLY");
    this.addEntry("INFO", `Total Processing Time: ${this.formatDuration(totalTime)}`);
    this.addEntry("INFO", `Total Tiles Processed: ${totalTiles}`);
    this.addEntry("INFO", `Average Time per Tile: ${avgTimePerTile}ms`);
    
    if (this.sessionInfo) {
      const inputPixels = this.sessionInfo.inputSize.w * this.sessionInfo.inputSize.h;
      const outputPixels = this.sessionInfo.outputSize.w * this.sessionInfo.outputSize.h;
      const pixelsPerSecond = Math.round(outputPixels / (totalTime / 1000));
      
      this.addEntry("INFO", `Input Pixels: ${inputPixels.toLocaleString()}`);
      this.addEntry("INFO", `Output Pixels: ${outputPixels.toLocaleString()}`);
      this.addEntry("INFO", `Processing Speed: ${pixelsPerSecond.toLocaleString()} pixels/sec`);
    }
    
    this.addEntry("INFO", "=".repeat(80));
  }

  logError(error: string | Error, context?: Record<string, unknown>) {
    const errorMessage = error instanceof Error ? error.message : error;
    this.addEntry("ERROR", `❌ ${errorMessage}`, context);
  }

  logWarning(message: string, context?: Record<string, unknown>) {
    this.addEntry("WARN", `⚠️  ${message}`, context);
  }

  logInfo(message: string, context?: Record<string, unknown>) {
    this.addEntry("INFO", message, context);
  }

  private createProgressBar(progress: number, width: number = 20): string {
    const filled = Math.round(progress * width);
    const empty = width - filled;
    return `[${"█".repeat(filled)}${"░".repeat(empty)}]`;
  }

  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  }

  getFormattedLog(): string {
    return this.entries.map(entry => {
      const dataStr = entry.data ? ` | ${JSON.stringify(entry.data)}` : "";
      return `[${entry.timestamp}] ${entry.level.padEnd(5)} | ${entry.message}${dataStr}`;
    }).join("\n");
  }

  getEntries(): LogEntry[] {
    return [...this.entries];
  }

  clear() {
    this.entries = [];
    this.tileStartTimes.clear();
  }
}

// Utility funkce pro vytvoření názvu souboru s lepším formátem
export function createEnhancedLogFilename(params: {
  outputWidth: number;
  outputHeight: number;
  model: string;
  date?: Date;
}): string {
  // Disable creating new enhanced log file names when logging is turned off
  return "";
}

// Funkce pro flush enhanced logů
export async function flushEnhancedLogs(filename: string, content: string): Promise<void> {
  // logging disabled
  return;
}
