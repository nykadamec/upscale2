"use client";

import ImageUploader from "./components/ImageUploader";
import UpscaleControls from "./components/UpscaleControls";
import CanvasDisplay from "./components/CanvasDisplay";
import ResultDownload from "./components/ResultDownload";
import { useUpscaler } from "./hooks/useUpscaler";

export default function Home() {
  const ups = useUpscaler();

  const outputLabel = ups.inputSize
    ? `Výstup (${ups.inputSize.w * ups.scale}×${ups.inputSize.h * ups.scale})`
    : "Výstup";

  return (
    <div className="min-h-screen bg-gradient-to-b from-neutral-100 to-white text-neutral-900">
      <div className="mx-auto max-w-5xl px-6 py-10">
        {ups.showRecoveryModal && (
          <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="font-medium text-amber-900">Nalezena nedokončená relace</div>
                <div className="mt-1 text-amber-800">Chcete navázat na předchozí session nebo ji zahodit?</div>
                <ul className="mt-2 list-disc pl-5 text-amber-800">
                  {ups.crashedSessions.slice(0,3).map((s) => (
                    <li key={s.id}>{s.inputFileName} · {s.inputSize.w}×{s.inputSize.h} · {Math.round(s.progress)}%</li>
                  ))}
                  {ups.crashedSessions.length > 3 && (<li>… a další</li>)}
                </ul>
              </div>
              <div className="flex shrink-0 gap-2">
                {ups.crashedSessions[0] && (
                  <button
                    className="rounded-lg bg-amber-600 px-3 py-1.5 text-white shadow-sm hover:bg-amber-700"
                    onClick={() => ups.restoreSession(ups.crashedSessions[0])}
                  >Navázat</button>
                )}
                <button
                  className="rounded-lg border border-amber-300 px-3 py-1.5 text-amber-900 hover:bg-amber-100"
                  onClick={() => ups.discardAllSessions()}
                >Zahodit vše</button>
                <button
                  className="rounded-lg border border-amber-300 px-3 py-1.5 text-amber-900 hover:bg-amber-100"
                  onClick={() => ups.setShowRecoveryModal(false)}
                >Později</button>
              </div>
            </div>
          </div>
        )}
        <header className="mb-10 flex items-center justify-between">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight">Upscale Studio</h1>
          <UpscaleControls
            scale={ups.scale}
            setScale={ups.setScale}
            modelType={ups.modelType}
            setModelType={ups.setModelType}
            availableModels={ups.availableModels}
            patchSize={ups.patchSize}
            patchOptions={ups.patchOptions}
            setPatchSize={ups.setPatchSize}
            padding={ups.padding}
            setPadding={ups.setPadding}
            tiles={ups.tiles}
            setTiles={ups.setTiles}
            upscale={ups.upscale}
            stopUpscale={ups.stopUpscale}
            isUpscaling={ups.isUpscaling}
            inputUrl={ups.inputUrl}
            backend={ups.backend}
            setBackend={ups.setBackend}
            isMobile={ups.isMobile}
            safeMode={ups.safeMode}
            setSafeMode={ups.setSafeMode}
            canContinue={ups.canContinue}
            continueUpscale={ups.continueUpscale}
          />
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ImageUploader
            onDrop={ups.onDrop}
            onChange={ups.onChange}
            inputUrl={ups.inputUrl}
            inputSize={ups.inputSize}
          />
          <div>
            <CanvasDisplay
              canvasRef={ups.canvasRef}
              progress={ups.progress}
              isUpscaling={ups.isUpscaling}
              resultUrl={ups.resultUrl}
              outputLabel={outputLabel}
              showProgressOverlay={ups.canContinue}
              downloadButton={
                ups.canDownload ? (
                  <ResultDownload
                    resultUrl={ups.resultUrl}
                    scale={ups.scale}
                    inputSize={ups.inputSize}
                    canDownload={ups.canDownload}
                  />
                ) : undefined
              }
            />
          </div>
        </div>

        <p className="mt-8 text-center text-xs text-neutral-500">
          Běží lokálně v prohlížeči pomocí UpscalerJS a TensorFlow.js. Velké obrázky mohou trvat déle.
        </p>
      </div>
    </div>
  );
}
