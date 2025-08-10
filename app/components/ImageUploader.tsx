"use client";

import React from "react";
import type { UseUpscalerReturn } from "../hooks/useUpscaler";

type Props = Pick<UseUpscalerReturn, "onDrop" | "onChange" | "inputUrl" | "inputSize">;

export default function ImageUploader({ onDrop, onChange, inputUrl, inputSize }: Props) {
  return (
    <div className="rounded-2xl border border-black/10 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm font-medium">Vstup {inputSize ? `(${inputSize.w}×${inputSize.h})` : ""}</p>
        <label className="cursor-pointer rounded-lg border border-black/10 px-3 py-1.5 text-sm shadow-sm hover:bg-black/5">
          Nahrát
          <input type="file" accept="image/*" className="hidden" onChange={onChange} />
        </label>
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





