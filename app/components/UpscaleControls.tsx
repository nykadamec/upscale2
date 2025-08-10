"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<
  UseUpscalerReturn,
  "scale" | "setScale" | "modelType" | "setModelType" | "availableModels" | "patchSize" | "setPatchSize" | "patchOptions" | "upscale" | "stopUpscale" | "isUpscaling" | "inputUrl"
>;

export default function UpscaleControls({
  scale,
  setScale,
  modelType,
  setModelType,
  availableModels,
  patchSize,
  setPatchSize,
  patchOptions,
  upscale,
  stopUpscale,
  isUpscaling,
  inputUrl,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Model</span>
        <select
          value={modelType}
          onChange={(e) => setModelType(e.target.value as any)}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          {availableModels.map((model) => (
            <option key={model.id} value={model.id} title={model.description}>
              {model.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Scale</span>
        <select
          value={scale}
          onChange={(e) => setScale(Number(e.target.value) as 2 | 3 | 4)}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          <option value={2}>2×</option>
          <option value={3}>3×</option>
          <option value={4}>4×</option>
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Patch</span>
        <select
          value={patchSize}
          onChange={(e) => setPatchSize(Number(e.target.value))}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          {(patchOptions && patchOptions.length ? patchOptions : [64, 96, 128, 160, 192, 224]).map((ps) => (
            <option key={ps} value={ps}>{ps}px</option>
          ))}
        </select>
      </label>
      <button
        onClick={upscale}
        disabled={!inputUrl || isUpscaling}
        className="rounded-xl bg-black text-white px-4 py-2 text-sm font-medium shadow-sm transition disabled:opacity-50 hover:bg-black/90"
      >
        {isUpscaling ? "Zvětšuji…" : "Zvětšit"}
      </button>
      {isUpscaling && (
        <button
          onClick={stopUpscale}
          className="rounded-xl border border-black/10 px-4 py-2 text-sm font-medium shadow-sm hover:bg-black/5"
        >
          Stop
        </button>
      )}
    </div>
  );
}


