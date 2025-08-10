"use client";

import type { ScaleFactor, ModelType } from "./helpers";

export interface UpscaleSession {
  id: string;
  timestamp: number;
  startTime: number;
  inputImage: string; // base64 data URL
  inputFileName: string;
  inputSize: { w: number; h: number };
  parameters: {
    scale: ScaleFactor;
    modelType: ModelType;
    patchSize: number;
    padding: number;
    tiles: number;
    backend: string;
  };
  progress: number;
  status: 'running' | 'paused' | 'completed' | 'error';
  heartbeat: number;
  errorMessage?: string;
}

const STORAGE_KEY = 'upscale_sessions';
const HEARTBEAT_INTERVAL = 5000; // 5 sekund
const CRASH_TIMEOUT = 30000; // 30 sekund

let heartbeatInterval: NodeJS.Timeout | null = null;

// Utility funkce pro práci s localStorage
function getStorageData(): UpscaleSession[] {
  if (typeof window === 'undefined') return [];
  
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Chyba při čtení z localStorage:', error);
    return [];
  }
}

function setStorageData(sessions: UpscaleSession[]): void {
  if (typeof window === 'undefined') return;
  
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch (error) {
    console.error('Chyba při zápisu do localStorage:', error);
  }
}

// Vytvoření nové session
export function createSession(
  inputImage: string,
  inputFileName: string,
  inputSize: { w: number; h: number },
  parameters: UpscaleSession['parameters']
): UpscaleSession {
  const session: UpscaleSession = {
    id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    timestamp: Date.now(),
    startTime: Date.now(),
    inputImage,
    inputFileName,
    inputSize,
    parameters,
    progress: 0,
    status: 'running',
    heartbeat: Date.now()
  };

  const sessions = getStorageData();
  sessions.push(session);
  setStorageData(sessions);

  return session;
}

// Aktualizace session
export function updateSession(sessionId: string, updates: Partial<UpscaleSession>): void {
  const sessions = getStorageData();
  const sessionIndex = sessions.findIndex(s => s.id === sessionId);
  
  if (sessionIndex !== -1) {
    sessions[sessionIndex] = { ...sessions[sessionIndex], ...updates };
    setStorageData(sessions);
  }
}

// Aktualizace progress
export function updateProgress(sessionId: string, progress: number): void {
  updateSession(sessionId, { 
    progress, 
    heartbeat: Date.now(),
    timestamp: Date.now()
  });
}

// Označení session jako dokončené
export function completeSession(sessionId: string): void {
  updateSession(sessionId, { 
    status: 'completed',
    progress: 100,
    timestamp: Date.now()
  });
}

// Označení session jako chybné
export function errorSession(sessionId: string, errorMessage: string): void {
  updateSession(sessionId, { 
    status: 'error',
    errorMessage,
    timestamp: Date.now()
  });
}

// Smazání session
export function deleteSession(sessionId: string): void {
  const sessions = getStorageData();
  const filteredSessions = sessions.filter(s => s.id !== sessionId);
  setStorageData(filteredSessions);
}

// Získání session podle ID
export function getSession(sessionId: string): UpscaleSession | null {
  const sessions = getStorageData();
  return sessions.find(s => s.id === sessionId) || null;
}

// Získání všech aktivních sessions
export function getActiveSessions(): UpscaleSession[] {
  const sessions = getStorageData();
  return sessions.filter(s => s.status === 'running' || s.status === 'paused');
}

// Detekce crashnutých sessions
export function getCrashedSessions(): UpscaleSession[] {
  const sessions = getStorageData();
  const now = Date.now();
  
  return sessions.filter(session => {
    if (session.status !== 'running') return false;
    
    const timeSinceHeartbeat = now - session.heartbeat;
    return timeSinceHeartbeat > CRASH_TIMEOUT;
  });
}

// Vyčištění starých sessions
export function cleanupOldSessions(maxAge: number = 24 * 60 * 60 * 1000): void {
  const sessions = getStorageData();
  const now = Date.now();
  
  const activeSessions = sessions.filter(session => {
    const age = now - session.timestamp;
    
    // Zachovat aktivní sessions bez ohledu na věk
    if (session.status === 'running' || session.status === 'paused') {
      return true;
    }
    
    // Smazat staré dokončené/chybné sessions
    return age < maxAge;
  });
  
  setStorageData(activeSessions);
}

// Spuštění heartbeat pro session
export function startHeartbeat(sessionId: string): void {
  stopHeartbeat(); // Zastavit předchozí heartbeat
  
  heartbeatInterval = setInterval(() => {
    updateSession(sessionId, { heartbeat: Date.now() });
  }, HEARTBEAT_INTERVAL);
}

// Zastavení heartbeat
export function stopHeartbeat(): void {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
}

// Získání statistik sessions
export function getSessionStats(): {
  total: number;
  running: number;
  completed: number;
  crashed: number;
  errors: number;
} {
  const sessions = getStorageData();
  const crashed = getCrashedSessions();
  
  return {
    total: sessions.length,
    running: sessions.filter(s => s.status === 'running').length,
    completed: sessions.filter(s => s.status === 'completed').length,
    crashed: crashed.length,
    errors: sessions.filter(s => s.status === 'error').length
  };
}

// Export všech sessions pro debugging
export function exportSessions(): UpscaleSession[] {
  return getStorageData();
}

// Import sessions (pro debugging/restore)
export function importSessions(sessions: UpscaleSession[]): void {
  setStorageData(sessions);
}

// Vyčištění všech sessions
export function clearAllSessions(): void {
  setStorageData([]);
  stopHeartbeat();
}
