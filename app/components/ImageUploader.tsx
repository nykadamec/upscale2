"use client";

import React, { useRef } from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<UseUpscalerReturn, "onDrop" | "onChange" | "inputUrl" | "inputSize">;

export default function ImageUploader({ onDrop, onChange, inputUrl, inputSize }: Props) {
  const isApple = typeof navigator !== "undefined" && (/(iPhone|iPad|iPod)/i.test(navigator.userAgent) || /Macintosh/i.test(navigator.userAgent));
  const photosInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-medium">Vstup {inputSize ? `(${inputSize.w}×${inputSize.h})` : ""}</p>
        <div className="flex items-center gap-2">
          <label className="cursor-pointer rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5">
            Nahrát
            <input type="file" accept="image/*" className="hidden" onChange={onChange} />
          </label>
          {isApple && (
            <button
              type="button"
              className="cursor-pointer rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5"
              onClick={() => photosInputRef.current?.click()}
              title="Nahrát z Apple Photos"
            >
              Z Apple Photos
            </button>
          )}
          {/* Skrytý input pro Apple Photos (iOS/macOS otevře volbu Fotky) */}
          <input
            ref={photosInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={onChange}
          />
        </div>
      </div>
      <div
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        className="relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-50 flex items-center justify-center"
      >
        {inputUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={inputUrl} alt="Input" className="h-full w-auto object-contain" />
        ) : (
          <div className="text-center text-neutral-500">Přetáhni sem obrázek nebo klikni na Nahrát</div>
        )}
      </div>
    </div>
  );
}





