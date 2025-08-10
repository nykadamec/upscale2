"use client";

import { x2 as esrganSlimX2, x3 as esrganSlimX3, x4 as esrganSlimX4 } from "@upscalerjs/esrgan-slim";

export type ScaleFactor = 2 | 3 | 4;

export type ModelType = "esrgan-slim" | "esrgan-medium" | "esrgan-thick" | "default";

export interface ModelInfo {
  id: ModelType;
  name: string;
  description: string;
  speed: "fast" | "medium" | "slow";
  quality: "good" | "better" | "best";
}

export const AVAILABLE_MODELS: ModelInfo[] = [
  {
    id: "esrgan-slim",
    name: "ESRGAN Slim",
    description: "Nejrychlejší, optimalizovaný pro prohlížeč",
    speed: "fast",
    quality: "good"
  },
  {
    id: "esrgan-medium",
    name: "ESRGAN Medium",
    description: "Vyvážený poměr rychlosti a kvality",
    speed: "medium",
    quality: "better"
  },
  {
    id: "esrgan-thick",
    name: "ESRGAN Thick",
    description: "Nejlepší kvalita, pomalejší",
    speed: "slow",
    quality: "best"
  },
  {
    id: "default",
    name: "Default Model",
    description: "Výchozí model UpscalerJS",
    speed: "fast",
    quality: "good"
  }
];

export async function getModelForScaleAndType(scale: ScaleFactor, modelType: ModelType) {
  switch (modelType) {
    case "esrgan-slim":
      if (scale === 2) return esrganSlimX2;
      if (scale === 3) return esrganSlimX3;
      return esrganSlimX4;

    case "esrgan-medium":
      // Dynamicky importuj medium modely
      const { x2: mediumX2, x3: mediumX3, x4: mediumX4 } = await import("@upscalerjs/esrgan-medium");
      if (scale === 2) return mediumX2;
      if (scale === 3) return mediumX3;
      return mediumX4;

    case "esrgan-thick":
      // Dynamicky importuj thick modely
      const { x2: thickX2, x3: thickX3, x4: thickX4 } = await import("@upscalerjs/esrgan-thick");
      if (scale === 2) return thickX2;
      if (scale === 3) return thickX3;
      return thickX4;

    case "default":
      // Dynamicky importuj default model
      const { default: defaultModel } = await import("@upscalerjs/default-model");
      return defaultModel;

    default:
      // Fallback na esrgan-slim
      if (scale === 2) return esrganSlimX2;
      if (scale === 3) return esrganSlimX3;
      return esrganSlimX4;
  }
}

// Zachovej původní funkci pro zpětnou kompatibilitu
export function getModelForScale(scale: ScaleFactor) {
  if (scale === 2) return esrganSlimX2;
  if (scale === 3) return esrganSlimX3;
  return esrganSlimX4;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}





