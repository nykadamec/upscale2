"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<UseUpscalerReturn, "canvasRef" | "progress" | "isUpscaling" | "resultUrl"> & {
  outputLabel: string;
  downloadButton?: React.ReactNode;
  showProgressOverlay?: boolean;
};

export default function CanvasDisplay({ canvasRef, progress, isUpscaling, resultUrl, outputLabel, downloadButton, showProgressOverlay }: Props) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-medium">{outputLabel}</p>
        {downloadButton}
      </div>
      <div className={`relative w-full overflow-hidden rounded-xl bg-neutral-50 flex items-center justify-center ${!isUpscaling && !resultUrl && !showProgressOverlay ? 'aspect-video' : ''}`}>
        <canvas ref={canvasRef} className="w-full h-auto max-h-[70vh]" />
        {(isUpscaling || showProgressOverlay) && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
            <div className="h-6 w-64 rounded-lg bg-neutral-800/70 border border-neutral-700/30 overflow-hidden relative shadow-md backdrop-blur-sm">
              <div
                className="h-full bg-gradient-to-r from-emerald-500/90 to-green-500/90 transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              />
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="text-xs font-medium text-white drop-shadow-md tracking-wide">{progress}%</span>
              </div>
            </div>
          </div>
        )}
        {!isUpscaling && !resultUrl && !showProgressOverlay && (
          <div className="absolute text-center text-neutral-500">Výsledek se zobrazí zde</div>
        )}
      </div>
    </div>
  );
}





