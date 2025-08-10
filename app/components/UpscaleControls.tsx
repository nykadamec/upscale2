"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";
import type { ModelType } from "../utils/helpers";

type Props = Pick<
  UseUpscalerReturn,
  "scale" | "setScale" | "modelType" | "setModelType" | "availableModels" | "patchSize" | "setPatchSize" | "patchOptions" | "padding" | "setPadding" | "tiles" | "setTiles" | "upscale" | "stopUpscale" | "isUpscaling" | "inputUrl" | "backend" | "setBackend" | "isMobile" | "safeMode" | "setSafeMode" | "canContinue" | "continueUpscale"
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
  padding,
  setPadding,
  tiles,
  setTiles,
  upscale,
  stopUpscale,
  isUpscaling,
  inputUrl,
  backend,
  setBackend,
  isMobile,
  safeMode,
  setSafeMode,
  canContinue,
  continueUpscale,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-black/10 bg-white/70 p-4 shadow-sm backdrop-blur-sm">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Model</span>
        <select
          value={modelType}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setModelType(e.target.value as ModelType)}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          {availableModels.map((model) => (
            <option key={model.id} value={model.id} title={model.description}>
              {model.name}
            </option>
          ))}
        </select>
      </label>

      {isMobile && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-neutral-600">Backend</span>
          <select
            value={backend}
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setBackend(e.target.value as "auto" | "webgl" | "webgpu" | "wasm" | "cpu")}
            className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
            title="Auto/WebGPU/WebGL/WASM/CPU"
          >
            <option value="auto">Auto</option>
            <option value="webgpu">WebGPU</option>
            <option value="webgl">WebGL</option>
            <option value="wasm">WASM</option>
            <option value="cpu">CPU</option>
          </select>
        </label>
      )}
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
        <span className="text-neutral-600">Patch size</span>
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

      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Tiles</span>
        <select
          value={tiles}
          onChange={(e) => setTiles(Math.max(1, Math.min(8, Number(e.target.value))))}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          {[1,2,3,4,5,6,7,8].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-600">Padding</span>
        <select
          value={padding}
          onChange={(e) => setPadding(Math.max(0, Math.min(32, Number(e.target.value))))}
          className="rounded-xl border border-black/10 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-black/10"
        >
          {[0, 4, 8, 12, 16, 24, 32].map((p) => (
            <option key={p} value={p}>{p}px</option>
          ))}
        </select>
      </label>

      {isMobile && (
        <label className="flex items-center gap-2 text-sm">
          <span className="text-neutral-600">Safe mode</span>
          <input
            type="checkbox"
            checked={safeMode}
            onChange={(e) => setSafeMode(e.target.checked)}
            className="h-4 w-4"
          />
        </label>
      )}

      {canContinue ? (
        <button
          onClick={continueUpscale}
          disabled={!inputUrl || isUpscaling}
          className="group relative overflow-hidden rounded-xl bg-black text-white px-4 py-2 text-sm font-medium shadow-sm transition disabled:opacity-50 hover:bg-black/90"
        >
          <span className="relative z-10">Pokračovat</span>
          <span className="absolute inset-0 -translate-x-full bg-white/10 transition-transform group-hover:translate-x-0" />
        </button>
      ) : (
        <button
          onClick={upscale}
          disabled={!inputUrl || isUpscaling}
          className="group relative overflow-hidden rounded-xl bg-black text-white px-4 py-2 text-sm font-medium shadow-sm transition disabled:opacity-50 hover:bg-black/90"
        >
          <span className="relative z-10">{isUpscaling ? "Zvětšuji…" : "Zvětšit"}</span>
          <span className="absolute inset-0 -translate-x-full bg-white/10 transition-transform group-hover:translate-x-0" />
        </button>
      )}
      {isUpscaling && (
        <button
          onClick={stopUpscale}
          className="rounded-xl border border-black/10 px-4 py-2 text-sm font-medium shadow-sm hover:bg-red-50 hover:border-red-200 hover:text-red-600"
        >
          Stop
        </button>
      )}
    </div>
  );
}


