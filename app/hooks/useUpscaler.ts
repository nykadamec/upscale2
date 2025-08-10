"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Upscaler from "upscaler";
import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-webgl";
import { ScaleFactor, ModelType, getModelForScaleAndType, AVAILABLE_MODELS } from "../utils/helpers";
import { createLogFilename, flushLogs } from "../utils/logging";

type Size = { w: number; h: number };

export function useUpscaler() {
  const [inputUrl, setInputUrl] = useState<string | null>(null);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [scale, setScale] = useState<ScaleFactor>(2);
  const [modelType, setModelType] = useState<ModelType>("esrgan-slim");
  const [isUpscaling, setIsUpscaling] = useState(false);
  const [progress, setProgress] = useState(0);
  const DEFAULT_PATCH = Number(process.env.NEXT_PUBLIC_UPSCALER_PATCH_SIZE ?? 128);
  const [patchSize, setPatchSize] = useState<number>(Number.isFinite(DEFAULT_PATCH) ? DEFAULT_PATCH : 128);
  const DEFAULT_PADDING = Number(process.env.NEXT_PUBLIC_UPSCALER_PADDING ?? 8);
  const DEFAULT_TILES = Number(process.env.NEXT_PUBLIC_TILES ?? 1);

  const upscalerRef = useRef<InstanceType<typeof Upscaler> | null>(null);
  const upscalerScaleRef = useRef<ScaleFactor | null>(null);
  const upscalerModelRef = useRef<ModelType | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploadNameRef = useRef<string>("");
  const logFilenameRef = useRef<string>("");
  const logsBufferRef = useRef<string[]>([]);
  const lastFlushRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inputSize, setInputSize] = useState<Size | null>(null);

  // Adaptivní nabídka patchSize dle vstupního rozlišení a zvoleného scale
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  const roundTo = (n: number, step: number) => Math.round(n / step) * step;

  const computeAdaptivePatchOptions = useCallback((img: Size | null, s: ScaleFactor) => {
    if (!img) return [64, 96, 128, 160, 192, 224];
    const minDim = Math.max(64, Math.min(img.w, img.h));
    const maxAllowed = Math.min(320, minDim);
    // Použij DEFAULT_TILES pro výpočet cílové velikosti dlaždice
    const targetOutStep = 256 / Math.max(1, DEFAULT_TILES); // cílová velikost dlaždice na výstupu upravená podle počtu dlaždic
    const base = clamp(Math.round(targetOutStep / s + 2 * DEFAULT_PADDING), 64, maxAllowed);
    const b16 = clamp(roundTo(base, 16), 64, maxAllowed);
    const candidates = [b16 - 64, b16 - 32, b16, b16 + 32, b16 + 64];
    const list = candidates
      .map((v) => clamp(roundTo(v, 16), 64, maxAllowed))
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => a - b);
    return list.length ? list : [64, 96, 128, 160, 192, 224].filter((v) => v <= maxAllowed);
  }, [DEFAULT_PADDING, DEFAULT_TILES]);

  const patchOptions = useMemo(() => computeAdaptivePatchOptions(inputSize, scale), [inputSize, scale, computeAdaptivePatchOptions]);

  const ensureUpscaler = useCallback(async (s: ScaleFactor, m: ModelType) => {
    if (upscalerRef.current && upscalerScaleRef.current === s && upscalerModelRef.current === m) {
      return upscalerRef.current;
    }
    await tf.ready();
    try {
      await tf.setBackend("webgl");
      await tf.ready();
    } catch {}
    const model = await getModelForScaleAndType(s, m);
    upscalerRef.current = new Upscaler({ model });
    upscalerScaleRef.current = s;
    upscalerModelRef.current = m;
    return upscalerRef.current;
  }, []);

  const onFile = useCallback((file: File) => {
    // Reset current process & output if any
    abortRef.current?.abort();
    abortRef.current = null;
    setIsUpscaling(false);
    setProgress(0);
    setResultUrl(null);
    // Clear canvas
    const cvs = canvasRef.current;
    if (cvs) {
      const ctx = cvs.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        // optional neutral background to avoid remnants
        ctx.fillStyle = "#f4f4f5";
        ctx.fillRect(0, 0, cvs.width, cvs.height);
      }
    }

    const url = URL.createObjectURL(file);
    uploadNameRef.current = file.name || "upload";
    setInputUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
    const img = new Image();
    img.onload = () => {
      const size = { w: img.naturalWidth, h: img.naturalHeight } as Size;
      setInputSize(size);
      // Při nahrání nastav doporučený patchSize (střed nabídky)
      try {
        const opts = computeAdaptivePatchOptions(size, scale);
        if (opts && opts.length) setPatchSize(opts[Math.floor(opts.length / 2)]);
      } catch {}
    };
    img.src = url;
  }, []);

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  }, [onFile]);

  const onChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
  }, [onFile]);

  const upscale = useCallback(async () => {
    if (!inputUrl) return;
    setIsUpscaling(true);
    setProgress(0);
    try {
      abortRef.current?.abort();
      abortRef.current = new AbortController();
      const upscaler = await ensureUpscaler(scale, modelType);

      const outW = inputSize ? inputSize.w * scale : 0;
      const outH = inputSize ? inputSize.h * scale : 0;
      logFilenameRef.current = createLogFilename({ outputWidth: outW, outputHeight: outH });
      logsBufferRef.current = [
        JSON.stringify({ kind: "session", file: uploadNameRef.current || "upload", scale, model: modelType, patchSize, padding: DEFAULT_PADDING, tiles: DEFAULT_TILES, inputSize, outW, outH }),
      ];
      lastFlushRef.current = Date.now();

      const canvas = canvasRef.current;
      if (canvas && inputSize) {
        canvas.width = inputSize.w * scale;
        canvas.height = inputSize.h * scale;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#f4f4f5";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }
      // před výpočty si spočti krok dlaždice na výstupu (bez překryvu)
      const stepOut = Math.max(1, Math.floor((patchSize - 2 * DEFAULT_PADDING) * scale));

      const result = await upscaler.upscale(inputUrl, {
        output: "base64",
        patchSize,
        padding: DEFAULT_PADDING,
        awaitNextFrame: true,
        progressOutput: "tensor",
        signal: abortRef.current.signal,
        progress: (amount: number, slice?: unknown, sliceData?: { patchCoordinates?: unknown; row?: number; col?: number }) => {
          setProgress(Math.round(amount * 100));
          if (!slice || !sliceData) return;
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext("2d");
          if (!ctx) return;
          const coords = sliceData.patchCoordinates as
            | { pre?: { origin: [number, number]; size: [number, number] }; post?: { size: [number, number] } }
            | undefined;
          const { post, pre } = coords || {};
          const cvs = canvasRef.current!;
          const canvasW = cvs.width;
          const canvasH = cvs.height;
          const padding = DEFAULT_PADDING;
          const paddingOut = padding * scale;

          let x = 0, y = 0, w = 0, h = 0;
          const row = Number(sliceData.row ?? 0);
          const col = Number(sliceData.col ?? 0);
          if (pre && pre.origin && pre.size) {
            const preOrigin = pre.origin as [number, number];
            const preSize = pre.size as [number, number];
            // Pozici dopočítáme z gridu, ne z preOrigin => bez záporných hodnot a překryvu
            x = col * stepOut;
            y = row * stepOut;
            w = Math.max(0, Math.round((preSize[1] - 2 * padding) * scale));
            h = Math.max(0, Math.round((preSize[0] - 2 * padding) * scale));
            w = Math.min(w, canvasW - x);
            h = Math.min(h, canvasH - y);
            logsBufferRef.current.push(JSON.stringify({ kind: "tile-pre", amount, preOrigin, preSize, scale, x, y, w, h, canvasW, canvasH, row, col }));
          } else if (post && post.size) {
            const postSize = post.size as [number, number];
            // Pozice z gridu
            x = col * stepOut;
            y = row * stepOut;
            // Skutečná velikost výřezu od knihovny (už v out px)
            const pw = Math.max(0, Math.floor(postSize[1] - 2 * paddingOut));
            const ph = Math.max(0, Math.floor(postSize[0] - 2 * paddingOut));
            w = pw;
            h = ph;
            w = Math.min(w, canvasW - x);
            h = Math.min(h, canvasH - y);
            logsBufferRef.current.push(JSON.stringify({ kind: "tile-post", amount, row, col, postSize, scale, x, y, w, h, canvasW, canvasH }));
          } else {
            return;
          }

          const wDraw = Math.max(0, Math.min(w, canvasW - x));
          const hDraw = Math.max(0, Math.min(h, canvasH - y));
          if (wDraw <= 0 || hDraw <= 0) return;

          const temp = document.createElement("canvas");
          temp.width = w;
          temp.height = h;
          const drawX = Math.floor(x), drawY = Math.floor(y), drawW = Math.floor(wDraw), drawH = Math.floor(hDraw), patchW = Math.floor(w), patchH = Math.floor(h);
          void (async () => {
            let normalized: unknown | null = null;
            try {
              // @ts-expect-error TensorFlow.js slice dtype inspection
              const needsNorm = slice?.dtype === "float32";
              // @ts-expect-error TensorFlow.js expects a Tensor
              const tensorForPixels = needsNorm ? (normalized = tf.tidy(() => tf.clipByValue(slice, 0, 255).div(255))) : slice;
              // @ts-expect-error TensorFlow.js expects a Tensor
              await tf.browser.toPixels(tensorForPixels, temp);
              ctx.imageSmoothingEnabled = false;
              if (drawW < patchW || drawH < patchH) {
                ctx.drawImage(temp, 0, 0, drawW, drawH, drawX, drawY, drawW, drawH);
              } else {
                ctx.drawImage(temp, drawX, drawY, patchW, patchH);
              }
            } finally {
              const normTensor = normalized as { dispose?: () => void } | null;
              const sliceTensor = slice as { dispose?: () => void } | null;
              if (normTensor?.dispose) normTensor.dispose();
              if (sliceTensor?.dispose) sliceTensor.dispose();
            }
          })();

          const now = Date.now();
          if (now - (lastFlushRef.current || 0) > 1000 && logsBufferRef.current.length) {
            const entries = logsBufferRef.current.splice(0, logsBufferRef.current.length);
            lastFlushRef.current = now;
            void flushLogs(logFilenameRef.current, entries.map((e) => JSON.parse(e)) as Record<string, unknown>[]);
          }
        },
      });

      if (canvasRef.current) {
        setResultUrl(canvasRef.current.toDataURL("image/png"));
      } else {
        setResultUrl(result as string);
      }
      if (logsBufferRef.current.length) {
        const entries = logsBufferRef.current.splice(0, logsBufferRef.current.length);
        void flushLogs(logFilenameRef.current, entries.map((e) => JSON.parse(e)) as Record<string, unknown>[]);
      }
    } catch (err) {
      // Log chybu do konzole pro vývoj, ale bez eslint disable direktivy
      console.error(err);

      // Zkontroluj, jestli se jedná o zastavení uživatelem (AbortError)
      const isAborted = err instanceof Error && (
        err.name === 'AbortError' ||
        err.message.includes('aborted') ||
        err.message.includes('cancelled')
      );

      // Zobraz chybovou zprávu pouze pokud se nejedná o zastavení uživatelem
      if (!isAborted) {
        alert("Upscaling selhalo. Zkuste menší obrázek nebo jiný scale.");
      }
    } finally {
      setIsUpscaling(false);
      abortRef.current = null;
    }
  }, [ensureUpscaler, inputUrl, scale, modelType, inputSize, patchSize]);

  const stopUpscale = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsUpscaling(false);
  }, []);

  const canDownload = useMemo(() => Boolean(resultUrl), [resultUrl]);

  return {
    // state
    inputUrl,
    resultUrl,
    scale,
    modelType,
    patchSize,
    patchOptions,
    isUpscaling,
    progress,
    inputSize,
    canDownload,
    // refs
    canvasRef,
    // actions
    setScale,
    setModelType,
    setPatchSize,
    onDrop,
    onChange,
    upscale,
    stopUpscale,
    // constants
    availableModels: AVAILABLE_MODELS,
  } as const;
}

export type UseUpscalerReturn = ReturnType<typeof useUpscaler>;


