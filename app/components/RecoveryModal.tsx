"use client";

import React from "react";
import type { UpscaleSession } from "../utils/persistence";

interface RecoveryModalProps {
  sessions: UpscaleSession[];
  onRestore: (session: UpscaleSession) => void;
  onDiscard: (sessionId: string) => void;
  onDiscardAll: () => void;
  onClose: () => void;
  isVisible: boolean;
}

export default function RecoveryModal({
  sessions,
  onRestore,
  onDiscard,
  onDiscardAll,
  onClose,
  isVisible
}: RecoveryModalProps) {
  if (!isVisible || sessions.length === 0) {
    return null;
  }

  const formatTime = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleString('cs-CZ', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const formatDuration = (startTime: number, endTime: number) => {
    const duration = Math.floor((endTime - startTime) / 1000);
    const minutes = Math.floor(duration / 60);
    const seconds = duration % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'running': return 'text-blue-600 bg-blue-50';
      case 'paused': return 'text-yellow-600 bg-yellow-50';
      case 'error': return 'text-red-600 bg-red-50';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'running': return 'Běžel';
      case 'paused': return 'Pozastaven';
      case 'error': return 'Chyba';
      default: return 'Neznámý';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="mx-4 w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-6">
          <h2 className="text-xl font-semibold text-gray-900">
            Obnovení nedokončených procesů
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Nalezli jsme {sessions.length} nedokončený{sessions.length === 1 ? '' : sessions.length < 5 ? 'é' : 'ých'} 
            {' '}proces{sessions.length === 1 ? '' : sessions.length < 5 ? 'y' : 'ů'} upscaling. 
            Chcete některý z nich obnovit?
          </p>
        </div>

        <div className="max-h-96 space-y-3 overflow-y-auto">
          {sessions.map((session) => (
            <div
              key={session.id}
              className="rounded-xl border border-gray-200 bg-gray-50 p-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium text-gray-900">
                      {session.inputFileName}
                    </h3>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusColor(session.status)}`}>
                      {getStatusText(session.status)}
                    </span>
                  </div>
                  
                  <div className="mt-2 grid grid-cols-2 gap-4 text-sm text-gray-600">
                    <div>
                      <span className="font-medium">Rozměry:</span>{' '}
                      {session.inputSize.w}×{session.inputSize.h} → {' '}
                      {session.inputSize.w * session.parameters.scale}×{session.inputSize.h * session.parameters.scale}
                    </div>
                    <div>
                      <span className="font-medium">Model:</span>{' '}
                      {session.parameters.modelType} ({session.parameters.scale}×)
                    </div>
                    <div>
                      <span className="font-medium">Začátek:</span>{' '}
                      {formatTime(session.startTime)}
                    </div>
                    <div>
                      <span className="font-medium">Doba běhu:</span>{' '}
                      {formatDuration(session.startTime, session.heartbeat)}
                    </div>
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">Progress:</span>
                      <span className="font-medium">{session.progress}%</span>
                    </div>
                    <div className="mt-1 h-2 w-full rounded-full bg-gray-200">
                      <div
                        className="h-full rounded-full bg-blue-500 transition-all duration-300"
                        style={{ width: `${session.progress}%` }}
                      />
                    </div>
                  </div>

                  {session.errorMessage && (
                    <div className="mt-2 rounded-lg bg-red-50 p-2 text-sm text-red-700">
                      <span className="font-medium">Chyba:</span> {session.errorMessage}
                    </div>
                  )}
                </div>

                <div className="ml-4 flex flex-col gap-2">
                  <button
                    onClick={() => onRestore(session)}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                  >
                    Obnovit
                  </button>
                  <button
                    onClick={() => onDiscard(session.id)}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
                  >
                    Smazat
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-between">
          <button
            onClick={onDiscardAll}
            className="rounded-lg border border-red-300 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2"
          >
            Smazat vše
          </button>
          
          <div className="flex gap-3">
            <button
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
            >
              Zavřít
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
