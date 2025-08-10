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
            upscale={ups.upscale}
            stopUpscale={ups.stopUpscale}
            isUpscaling={ups.isUpscaling}
            inputUrl={ups.inputUrl}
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
