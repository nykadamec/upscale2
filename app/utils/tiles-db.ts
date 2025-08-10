"use client";

// Jednoduché IndexedDB API pro ukládání hotových tiles (dataURL) per session

type TileKey = { sessionId: string; row: number; col: number };
export type StoredTile = TileKey & { x: number; y: number; w: number; h: number; dataUrl: string };

const DB_NAME = "upscale_tiles_db";
const STORE = "tiles";
const DB_VERSION = 1;

async function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB není k dispozici"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: ["sessionId", "row", "col"] });
        store.createIndex("by_session", "sessionId", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function putTile(tile: StoredTile): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(tile);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getTilesBySession(sessionId: string): Promise<StoredTile[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const idx = store.index("by_session");
    const req = idx.getAll(sessionId);
    req.onsuccess = () => resolve(req.result as StoredTile[]);
    req.onerror = () => reject(req.error);
  });
}

export async function hasTile(sessionId: string, row: number, col: number): Promise<boolean> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const req = store.get([sessionId, row, col]);
    req.onsuccess = () => resolve(Boolean(req.result));
    req.onerror = () => reject(req.error);
  });
}

export async function clearTiles(sessionId: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const idx = store.index("by_session");
    const req = idx.getAllKeys(sessionId);
    req.onsuccess = () => {
      const keys = req.result as [string, number, number][];
      keys.forEach((key) => store.delete(key));
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}


