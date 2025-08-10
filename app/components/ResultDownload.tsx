"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<UseUpscalerReturn, "resultUrl" | "scale" | "inputSize" | "canDownload">;

export default function ResultDownload({ resultUrl, scale, inputSize, canDownload }: Props) {
  const isIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const canShare: boolean = typeof navigator !== "undefined" && typeof (navigator as Navigator & { share?: unknown }).share === "function";
  const share = async () => {
    if (!resultUrl) return;
    try {
      const nav = navigator as Navigator & { share?: (data: { title?: string; text?: string; url?: string }) => Promise<void> };
      if (typeof nav.share === "function") {
        await nav.share({
          title: `Upscaled ${scale}x`,
          text: inputSize ? `${inputSize.w * scale}×${inputSize.h * scale}` : undefined,
          url: resultUrl,
        });
      } else {
        window.open(resultUrl, "_blank");
      }
    } catch {}
  };
  return (
    <>
      {canDownload && (
        <div className="flex items-center gap-2">
          <a
            href={resultUrl!}
            download={`upscaled-${scale}x.png`}
            className="rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5"
          >
            Stáhnout {inputSize ? `(${inputSize.w * scale}×${inputSize.h * scale})` : ""}
          </a>
          {isIOS && (
            <a
              href={resultUrl!}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5"
            >
              Otevřít (iOS)
            </a>
          )}
          {canShare && (
            <button
              onClick={share}
              className="rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5"
            >
              Sdílet
            </button>
          )}
        </div>
      )}
    </>
  );
}





