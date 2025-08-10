"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<UseUpscalerReturn, "resultUrl" | "scale" | "inputSize" | "canDownload">;

export default function ResultDownload({ resultUrl, scale, inputSize, canDownload }: Props) {
  return (
    <>
      {canDownload && (
        <a
          href={resultUrl!}
          download={`upscaled-${scale}x.png`}
          className="rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5"
        >
          Stáhnout {inputSize ? `(${inputSize.w * scale}×${inputSize.h * scale})` : ""}
        </a>
      )}
    </>
  );
}





