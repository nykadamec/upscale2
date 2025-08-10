"use client";

import { useCallback, useMemo, useRef, useState, useEffect } from "react";
import Upscaler from "upscaler";
import * as tf from "@tensorflow/tfjs";
import "@tensorflow/tfjs-backend-webgl";
import "@tensorflow/tfjs-backend-wasm";
import "@tensorflow/tfjs-backend-webgpu";
import { setWasmPaths } from "@tensorflow/tfjs-backend-wasm";
import { ScaleFactor, ModelType, getModelForScaleAndType, AVAILABLE_MODELS } from "../utils/helpers";
import { createLogFilename, flushLogs } from "../utils/logging";
import { EnhancedLogger, createEnhancedLogFilename, flushEnhancedLogs } from "../utils/enhanced-logging";
  import { putTile, getTilesBySession, hasTile, clearTiles, type StoredTile } from "../utils/tiles-db";
import {
  createSession,
  updateProgress,
  completeSession,
  errorSession,
  deleteSession,
    getCrashedSessions,
    getActiveSessions,
  startHeartbeat,
  stopHeartbeat,
  cleanupOldSessions,
    type UpscaleSession,
    exportSessions
} from "../utils/persistence";

type Size = { w: number; h: number };
type BackendChoice = "auto" | "webgl" | "webgpu" | "cpu" | "wasm";
type TFBackendName = "cpu" | "webgl" | "wasm" | "webgpu";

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
  const [padding, setPadding] = useState<number>(Number.isFinite(DEFAULT_PADDING) ? DEFAULT_PADDING : 8);
  const [tiles, setTiles] = useState<number>(Number.isFinite(DEFAULT_TILES) ? DEFAULT_TILES : 1);
  const [backend, setBackend] = useState<BackendChoice>("auto");
  const isIOS = typeof navigator !== "undefined" && /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isMobile = typeof navigator !== "undefined" && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const [safeMode, setSafeMode] = useState<boolean>(isMobile);

  // State pro crash recovery
  const [crashedSessions, setCrashedSessions] = useState<UpscaleSession[]>([]);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);

  const upscalerRef = useRef<InstanceType<typeof Upscaler> | null>(null);
  const upscalerScaleRef = useRef<ScaleFactor | null>(null);
  const upscalerModelRef = useRef<ModelType | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const uploadNameRef = useRef<string>("");
  const logFilenameRef = useRef<string>("");
  const logsBufferRef = useRef<string[]>([]);
  const lastFlushRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const enhancedLoggerRef = useRef<EnhancedLogger>(new EnhancedLogger());
  const enhancedLogFilenameRef = useRef<string>("");
  const [inputSize, setInputSize] = useState<Size | null>(null);
  const [canContinue, setCanContinue] = useState<boolean>(false);
  const completedTilesRef = useRef<Set<string>>(new Set());

  // Ref pro current session
  const currentSessionRef = useRef<UpscaleSession | null>(null);

  // Inicializace a crash detection
  useEffect(() => {
    // Vyčištění starých sessions při startu
    cleanupOldSessions();

    const RECOVERY_MAX_AGE_MS = 5 * 60 * 1000; // 5 minut

    const refreshResumable = async () => {
      const now = Date.now();
      // Smazat expirované sessions i tiles
      const all = exportSessions();
      for (const s of all) {
        const last = Math.max(s.heartbeat, s.timestamp);
        if (now - last > RECOVERY_MAX_AGE_MS) {
          deleteSession(s.id);
          try { await clearTiles(s.id); } catch {}
        }
      }

      // Znovu načíst aktivní i crashnuté, a odfiltrovat dle stáří
      const crashed = getCrashedSessions();
      const active = getActiveSessions();
      const byId = new Map<string, UpscaleSession>();
      [...active, ...crashed].forEach(s => {
        const last = Math.max(s.heartbeat, s.timestamp);
        if (now - last <= RECOVERY_MAX_AGE_MS) byId.set(s.id, s);
      });
      const resumable = Array.from(byId.values());
      setCrashedSessions(resumable);
      setShowRecoveryModal(resumable.length > 0);
    };

    void refreshResumable();

    const interval = setInterval(() => { void refreshResumable(); }, 60 * 1000);

    // Cleanup při unmount
    return () => {
      stopHeartbeat();
      if (currentSessionRef.current) {
        completeSession(currentSessionRef.current.id);
      }
      clearInterval(interval);
    };
  }, []);

  // Adaptivní nabídka patchSize dle vstupního rozlišení a zvoleného scale
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
  const roundTo = (n: number, step: number) => Math.round(n / step) * step;

  const computeAdaptivePatchOptions = useCallback((img: Size | null, s: ScaleFactor) => {
    if (!img) return [64, 96, 128, 160, 192, 224];
    const minDim = Math.max(64, Math.min(img.w, img.h));
    const maxAllowed = Math.min(320, minDim);
    // Použij aktuální tiles a padding ze stavu místo defaultů
    const targetOutStep = 256 / Math.max(1, tiles); // cílová velikost dlaždice na výstupu upravená podle počtu dlaždic
    const base = clamp(Math.round(targetOutStep / s + 2 * padding), 64, maxAllowed);
    const b16 = clamp(roundTo(base, 16), 64, maxAllowed);
    const candidates = [b16 - 64, b16 - 32, b16, b16 + 32, b16 + 64];
    const list = candidates
      .map((v) => clamp(roundTo(v, 16), 64, maxAllowed))
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort((a, b) => a - b);
    return list.length ? list : [64, 96, 128, 160, 192, 224].filter((v) => v <= maxAllowed);
  }, [padding, tiles]);

  const patchOptions = useMemo(() => computeAdaptivePatchOptions(inputSize, scale), [inputSize, scale, computeAdaptivePatchOptions]);

  const ensureUpscaler = useCallback(async (s: ScaleFactor, m: ModelType) => {
    if (upscalerRef.current && upscalerScaleRef.current === s && upscalerModelRef.current === m) {
      return upscalerRef.current;
    }
    await tf.ready();
    const trySet = async (name: BackendChoice) => {
      try {
        if (name === "wasm") {
          setWasmPaths("https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-wasm@4.11.0/dist/");
        }
        await tf.setBackend(name as TFBackendName);
        await tf.ready();
        return tf.getBackend() === name;
      } catch {
        return false;
      }
    };

    if (backend !== "auto") {
      const ok = await trySet(backend);
      if (!ok) {
        const order: BackendChoice[] = ["webgpu", "webgl", "wasm", "cpu"];
        for (const b of order) {
          if (b === backend) continue;
          if (await trySet(b)) break;
        }
      }
    } else {
      const order: BackendChoice[] = isIOS ? ["wasm", "webgl", "cpu"] : ["webgpu", "webgl", "wasm", "cpu"];
      for (const b of order) {
        if (await trySet(b)) break;
      }
    }
    const model = await getModelForScaleAndType(s, m);
    upscalerRef.current = new Upscaler({ model });
    upscalerScaleRef.current = s;
    upscalerModelRef.current = m;
    return upscalerRef.current;
  }, [backend, isIOS]);

  const onFile = useCallback(async (file: File) => {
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

    // HEIC/HEIF konverze a MIME validace
    let workingFile: File | Blob = file;
    if (typeof window !== 'undefined' && /image\/(heic|heif)/i.test(file.type || "")) {
      try {
        const { default: heic2any } = await import("heic2any");
        const converted = await heic2any({ blob: file, toType: "image/png" });
        workingFile = Array.isArray(converted) ? converted[0] : (converted as Blob);
      } catch {
        alert("Nepodařilo se převést HEIC/HEIF. Zkuste PNG/JPEG/WEBP.");
        return;
      }
    }
    const mime = (workingFile as File).type || "";
    if (mime && !/image\/(png|jpeg|jpg|webp)/i.test(mime)) {
      alert("Nepodporovaný formát (zkuste PNG, JPEG nebo WEBP).");
      return;
    }

    const url = URL.createObjectURL(workingFile);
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
    img.onerror = () => {
      alert("Soubor se nepodařilo načíst (možná HEIC/HEIF). Zkuste prosím PNG/JPEG/WEBP.");
    };
    img.src = url;
  }, [computeAdaptivePatchOptions, scale]);

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) onFile(file);
  }, [onFile]);

  const onChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
  }, [onFile]);

  // Crash recovery funkce
  // Dopředu deklarujeme reference, aby závislosti seděly
  const performUpscalingRef = useRef<null | ((s: UpscaleSession) => Promise<void>)>(null);

  const restoreSession = useCallback(async (session: UpscaleSession) => {
    try {
      // Obnovit stav z session
      setScale(session.parameters.scale);
      setModelType(session.parameters.modelType);
      setPatchSize(session.parameters.patchSize);
      setPadding(session.parameters.padding);
      setTiles(session.parameters.tiles);
      setBackend(session.parameters.backend as BackendChoice);
      setInputSize(session.inputSize);
      setProgress(session.progress);

      // Obnovit obrázek (použij data URL, jinak fail-safe)
      if (session.inputImage && session.inputImage.startsWith("data:")) {
        setInputUrl(session.inputImage);
      } else {
        try {
          // Pokus o re-materializaci data URL z uložené session (fallback)
          const res = await fetch(session.inputImage);
          const blob = await res.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          setInputUrl(dataUrl);
        } catch {
          alert("Původní vstupní obrázek nelze obnovit. Prosím nahrajte jej znovu.");
          setShowRecoveryModal(false);
          return;
        }
      }
      uploadNameRef.current = session.inputFileName;

      // Nastavit current session
      currentSessionRef.current = session;

      // Zavřít modal
      setShowRecoveryModal(false);

      // Připravit navázání – uživatel musí ručně stisknout Pokračovat
      if (session.status === 'running' && session.progress < 100) {
        // předkreslit uložené tiles ihned po navázání, aby uživatel viděl progres
        try {
          const tiles = await getTilesBySession(session.id);
          const canvas = canvasRef.current;
          if (canvas && session.inputSize) {
            canvas.width = session.inputSize.w * session.parameters.scale;
            canvas.height = session.inputSize.h * session.parameters.scale;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.fillStyle = "#f4f4f5";
              ctx.fillRect(0, 0, canvas.width, canvas.height);
              completedTilesRef.current.clear();
              for (const t of tiles) {
                const img = new Image();
                await new Promise<void>((resolve) => {
                  img.onload = () => { ctx.drawImage(img, t.x, t.y, t.w, t.h); resolve(); };
                  img.src = t.dataUrl;
                });
                completedTilesRef.current.add(`${t.row}-${t.col}`);
              }
              // Nastav počáteční progress dle počtu dokončených tiles
              const patchSizeUsed = (isMobile && safeMode) ? Math.min(session.parameters.patchSize, 128) : session.parameters.patchSize;
              const stepOut = Math.max(1, Math.floor((patchSizeUsed - 2 * session.parameters.padding) * session.parameters.scale));
              const outW = session.inputSize.w * session.parameters.scale;
              const outH = session.inputSize.h * session.parameters.scale;
              const totalTiles = Math.ceil(outW / stepOut) * Math.ceil(outH / stepOut);
              const initialProgress = Math.min(100, Math.round((completedTilesRef.current.size / Math.max(1, totalTiles)) * 100));
              setProgress(initialProgress);
            }
          }
        } catch {}
        setCanContinue(true);
      }
    } catch (error) {
      console.error('Chyba při obnovení session:', error);
      errorSession(session.id, error instanceof Error ? error.message : 'Chyba při obnovení');
    }
  }, []);

  const discardSession = useCallback((sessionId: string) => {
    deleteSession(sessionId);
    void clearTiles(sessionId).catch(() => {});
    setCrashedSessions(prev => prev.filter(s => s.id !== sessionId));
  }, []);

  const discardAllSessions = useCallback(() => {
    crashedSessions.forEach(session => deleteSession(session.id));
    setCrashedSessions([]);
    setShowRecoveryModal(false);
  }, [crashedSessions]);



  const upscale = useCallback(async () => {
    if (!inputUrl || !inputSize) return;

    setIsUpscaling(true);
    setProgress(0);
    setResultUrl(null);

    try {
      // Převeď aktuální input URL (blob:) na perzistentní data URL pro recovery
      const toDataURL = async (u: string): Promise<string> => {
        if (u.startsWith("data:")) return u;
        try {
          const res = await fetch(u);
          const blob = await res.blob();
          return await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
        } catch {
          return u; // fallback
        }
      };
      const inputDataUrl = await toDataURL(inputUrl);

      // Vytvořit novou session pro crash recovery
      const session = createSession(
        inputDataUrl,
        uploadNameRef.current || "upload",
        inputSize,
        {
          scale,
          modelType,
          patchSize,
          padding,
          tiles,
          backend: backend === "auto" ? "webgl" : backend
        }
      );

      currentSessionRef.current = session;
      startHeartbeat(session.id);

      // Spustit upscaling bez workerů
      await performUpscaling(session);
    } catch (error) {
      setIsUpscaling(false);
      stopHeartbeat();
      if (currentSessionRef.current) {
        errorSession(currentSessionRef.current.id, error instanceof Error ? error.message : 'Neznámá chyba');
      }
      currentSessionRef.current = null;
      console.error('Chyba při upscaling:', error);
      alert(`Chyba při upscaling: ${error instanceof Error ? error.message : 'Neznámá chyba'}`);
    }
  }, [inputUrl, inputSize, scale, modelType, patchSize, padding, tiles, backend]);





  const performUpscaling = useCallback(async (session: UpscaleSession) => {
    // Původní implementace s TensorFlow.js
    try {

    abortRef.current?.abort();
    abortRef.current = new AbortController();
    const upscaler = await ensureUpscaler(session.parameters.scale, session.parameters.modelType);

    const outW = session.inputSize.w * session.parameters.scale;
    const outH = session.inputSize.h * session.parameters.scale;

      // Legacy logging disabled
      logFilenameRef.current = "";
      logsBufferRef.current = [];

    enhancedLoggerRef.current.clear();
    enhancedLogFilenameRef.current = createEnhancedLogFilename({
      outputWidth: outW,
      outputHeight: outH,
      model: session.parameters.modelType
    });

    enhancedLoggerRef.current.logSessionStart({
      file: session.inputFileName,
      scale: session.parameters.scale,
      model: session.parameters.modelType,
      backend: tf.getBackend(),
      patchSize: session.parameters.patchSize,
      padding: session.parameters.padding,
      tiles: session.parameters.tiles,
      inputSize: session.inputSize,
      outputSize: { w: outW, h: outH },
      startTime: new Date()
    });
    lastFlushRef.current = Date.now();

    const drawToCanvas = !(isMobile && safeMode);
    const canvas = canvasRef.current;
    if (canvas && session.inputSize) {
      if (drawToCanvas) {
        canvas.width = session.inputSize.w * session.parameters.scale;
        canvas.height = session.inputSize.h * session.parameters.scale;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#f4f4f5";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      } else {
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    // před výpočty si spočti krok dlaždice na výstupu (bez překryvu)
    const patchSizeUsed = (isMobile && safeMode) ? Math.min(session.parameters.patchSize, 128) : session.parameters.patchSize;
    const stepOut = Math.max(1, Math.floor((patchSizeUsed - 2 * session.parameters.padding) * session.parameters.scale));

    // Předkreslení uložených tiles, pokud existují
    const completedTiles = await getTilesBySession(session.id).catch(() => [] as StoredTile[]);
    if (drawToCanvas && completedTiles.length && canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        for (const t of completedTiles) {
          const img = new Image();
          await new Promise<void>((resolve) => {
            img.onload = () => { ctx.drawImage(img, t.x, t.y, t.w, t.h); resolve(); };
            img.src = t.dataUrl;
          });
        }
      }
    }

    const result = await upscaler.upscale(session.inputImage, {
        output: "base64",
        patchSize: patchSizeUsed,
        padding: session.parameters.padding,
        awaitNextFrame: true,
        progressOutput: "tensor",
        signal: abortRef.current.signal,
        progress: async (amount: number, slice?: unknown, sliceData?: { patchCoordinates?: unknown; row?: number; col?: number }) => {
          const progressPercent = Math.round(amount * 100);
          setProgress(progressPercent);
          updateProgress(session.id, progressPercent);

          if (!slice || !sliceData) return;
          const canvas = canvasRef.current;
          const ctx = canvas ? canvas.getContext("2d") : null;
          const coords = sliceData.patchCoordinates as
            | { pre?: { origin: [number, number]; size: [number, number] }; post?: { size: [number, number] } }
            | undefined;
          const { post, pre } = coords || {};
          const canvasW = canvas?.width ?? 0;
          const canvasH = canvas?.height ?? 0;
          const padding = session.parameters.padding;
          const paddingOut = padding * session.parameters.scale;

          let x = 0, y = 0, w = 0, h = 0;
          const row = Number(sliceData.row ?? 0);
          const col = Number(sliceData.col ?? 0);

          // Odhad celkového počtu tiles pro enhanced logging
          const totalTiles = Math.ceil(canvasW / stepOut) * Math.ceil(canvasH / stepOut);
          const currentTile = row * Math.ceil(canvasW / stepOut) + col + 1;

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

            // Původní logging
            logsBufferRef.current.push(JSON.stringify({ kind: "tile-pre", amount, preOrigin, preSize, scale, x, y, w, h, canvasW, canvasH, row, col }));

            // Enhanced logging
            enhancedLoggerRef.current.logTileStart({
              kind: "tile-pre",
              tileNumber: currentTile,
              totalTiles,
              progress: amount,
              position: { row, col },
              coordinates: { x, y, w, h }
            });

            // průběžný info log každých ~10%
            if (currentTile % Math.max(1, Math.floor(totalTiles / 10)) === 0) {
              enhancedLoggerRef.current.logProgress(currentTile, totalTiles);
            }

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

            // Původní logging
            logsBufferRef.current.push(JSON.stringify({ kind: "tile-post", amount, row, col, postSize, scale, x, y, w, h, canvasW, canvasH }));

            // Enhanced logging
            enhancedLoggerRef.current.logTileComplete({
              kind: "tile-post",
              tileNumber: currentTile,
              totalTiles,
              progress: amount,
              position: { row, col },
              coordinates: { x, y, w, h }
            });

            // Uložit hotový tile do IndexedDB, pokud ještě není
            if (drawToCanvas && w > 0 && h > 0) {
              void (async () => {
                try {
                  if (await hasTile(session.id, row, col)) return;
                  const tileCanvas = document.createElement("canvas");
                  tileCanvas.width = w;
                  tileCanvas.height = h;
                  const tctx = tileCanvas.getContext("2d");
                  if (tctx) {
                    if (canvas) {
                      tctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
                    }
                    const dataUrl = tileCanvas.toDataURL("image/png");
                    const record: StoredTile = { sessionId: session.id, row, col, x, y, w, h, dataUrl };
                    await putTile(record);
                  }
                } catch {}
              })();
            }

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
          let normalized: unknown | null = null;
          try {
            const s = slice as { dtype?: string } | undefined;
            const needsNorm = s?.dtype === "float32";
            const tensorForPixels = needsNorm
              ? (normalized = tf.tidy(() => tf.clipByValue(slice as unknown as tf.Tensor, 0, 255).div(255)))
              : (slice as unknown as tf.Tensor);
            // toPixels očekává 2D/3D; pokud přijde 4D, vybereme první slice
            const t = tensorForPixels as unknown as tf.Tensor;
            const t3 = (t.rank === 4) ? (t as tf.Tensor4D).slice([0, 0, 0, 0], [1, t.shape[1]!, t.shape[2]!, t.shape[3]!]).squeeze([0]) as tf.Tensor3D : (t as tf.Tensor3D);
            await tf.browser.toPixels(t3, temp);
            if (ctx) {
              ctx.imageSmoothingEnabled = false;
              if (drawW < patchW || drawH < patchH) {
                ctx.drawImage(temp, 0, 0, drawW, drawH, drawX, drawY, drawW, drawH);
              } else {
                ctx.drawImage(temp, drawX, drawY, patchW, patchH);
              }
            }
          } finally {
            const normTensor = normalized as { dispose?: () => void } | null;
            const sliceTensor = slice as { dispose?: () => void } | null;
            if (normTensor?.dispose) normTensor.dispose();
            if (sliceTensor?.dispose) sliceTensor.dispose();
          }

          // Synchronous save to ensure DB persist even on refresh/crash
          try {
            if (w > 0 && h > 0 && !(await hasTile(session.id, row, col))) {
              const tileCanvas = document.createElement("canvas");
              tileCanvas.width = w;
              tileCanvas.height = h;
              const tctx = tileCanvas.getContext("2d");
              if (tctx) {
                if (ctx && canvas) {
                  tctx.drawImage(canvas, x, y, w, h, 0, 0, w, h);
                } else {
                  tctx.drawImage(temp, 0, 0, w, h);
                }
                const dataUrl = tileCanvas.toDataURL("image/png");
                const record: StoredTile = { sessionId: session.id, row, col, x, y, w, h, dataUrl };
                await putTile(record);
              }
            }
          } catch {}

          const now = Date.now();
            // legacy flush disabled
        },
      });

      // Preferuj URL z knihovny, na mobilech je to šetrnější než toDataURL velkého canvasu
      if (result && typeof result === "string") {
        setResultUrl(result);
      } else if (canvasRef.current) {
        setResultUrl(canvasRef.current.toDataURL("image/png"));
      }

      // Flush původních logů
      if (logsBufferRef.current.length) {
        const entries = logsBufferRef.current.splice(0, logsBufferRef.current.length);
        void flushLogs(logFilenameRef.current, entries.map((e) => JSON.parse(e)) as Record<string, unknown>[]);
      }

      // Dokončení enhanced loggingu
      const totalTiles = Math.ceil((session.inputSize.h * session.parameters.scale) / Math.max(1, Math.floor((patchSizeUsed - 2 * session.parameters.padding) * session.parameters.scale)))
        * Math.ceil((session.inputSize.w * session.parameters.scale) / Math.max(1, Math.floor((patchSizeUsed - 2 * session.parameters.padding) * session.parameters.scale)));
      const totalTime = 0; // přesný čas může dodělat později (máme metriky per-tile)
      enhancedLoggerRef.current.logSessionComplete(totalTime, totalTiles);

      // Flush enhanced logů
      const enhancedLogContent = enhancedLoggerRef.current.getFormattedLog();
      void flushEnhancedLogs(enhancedLogFilenameRef.current, enhancedLogContent);

      // Dokončit session
      setIsUpscaling(false);
      setProgress(100);
      completeSession(session.id);
      stopHeartbeat();
      currentSessionRef.current = null;
    } catch (err) {
      // Log chybu do konzole pro vývoj
      console.error(err);

      // Session error handling
      setIsUpscaling(false);
      stopHeartbeat();
      if (currentSessionRef.current) {
        errorSession(currentSessionRef.current.id, err instanceof Error ? err.message : 'Neznámá chyba');
      }
      currentSessionRef.current = null;

      // Zkontroluj, jestli se jedná o zastavení uživatelem (AbortError)
      const isAborted = err instanceof Error && (
        err.name === 'AbortError' ||
        err.message.includes('aborted') ||
        err.message.includes('cancelled')
      );

      // Enhanced logging pro chyby
      if (isAborted) {
        enhancedLoggerRef.current.logWarning("Upscaling byl zastaven uživatelem");
      } else {
        enhancedLoggerRef.current.logError(err instanceof Error ? err : String(err));
      }

      // Flush enhanced logů i při chybě
      const enhancedLogContent = enhancedLoggerRef.current.getFormattedLog();
      void flushEnhancedLogs(enhancedLogFilenameRef.current, enhancedLogContent);

      // Re-throw pro parent error handling
      throw err;
    } finally {
      abortRef.current = null;
    }
  }, [ensureUpscaler, isMobile, safeMode]);

  // Zapiš aktuální implementaci do ref, aby ji restoreSession mohl použít
  useEffect(() => {
    performUpscalingRef.current = performUpscaling;
  }, [performUpscaling]);

  const stopUpscale = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsUpscaling(false);
    stopHeartbeat();

    if (currentSessionRef.current) {
      errorSession(currentSessionRef.current.id, 'Zastaveno uživatelem');
      currentSessionRef.current = null;
    }
  }, []);

  const continueUpscale = useCallback(async () => {
    const s = currentSessionRef.current;
    if (!s) return;
    setIsUpscaling(true);
    try {
      startHeartbeat(s.id);
      if (performUpscalingRef.current) {
        await performUpscalingRef.current(s);
      }
    } finally {
      setCanContinue(false);
    }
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
    padding,
    tiles,
    backend,
    isMobile,
    isIOS,
    safeMode,
    isUpscaling,
    progress,
    inputSize,
    canDownload,
    canContinue,
    // crash recovery state
    crashedSessions,
    showRecoveryModal,
    // refs
    canvasRef,
    // actions
    setScale,
    setModelType,
    setPatchSize,
    setPadding,
    setTiles,
    setBackend,
    setSafeMode,
    onDrop,
    onChange,
    upscale,
    stopUpscale,
    continueUpscale,
    // crash recovery actions
    restoreSession,
    discardSession,
    discardAllSessions,
    setShowRecoveryModal,
    // constants
    availableModels: AVAILABLE_MODELS,
  } as const;
}

export type UseUpscalerReturn = ReturnType<typeof useUpscaler>;


