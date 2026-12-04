import React, { useEffect, useState } from 'react';
import { NoteItem } from '../types';
import { Play, Pause, RotateCcw, Timer, Check, X } from 'lucide-react';

export type FocusPreset = 'focus25' | 'deep50' | 'break5';

const PRESET_SECONDS: Record<FocusPreset, number> = {
  focus25: 25 * 60,
  deep50: 50 * 60,
  break5: 5 * 60,
};

const PRESET_LABELS: Record<FocusPreset, string> = {
  focus25: '25m Foco',
  deep50: '50m Deep',
  break5: '5m Pausa',
};

export interface FocusTimerState {
  isOpen: boolean;
  isRunning: boolean;
  preset: FocusPreset;
  secondsLeft: number;
  linkedNoteId: string | null;
  completedSession: boolean;
}

interface FocusTimerBarProps {
  timer: FocusTimerState;
  pendingNotes: NoteItem[];
  onStartPause: () => void;
  onReset: () => void;
  onSelectPreset: (preset: FocusPreset) => void;
  onSelectLinkedNote: (noteId: string | null) => void;
  onCompleteLinkedNote?: (noteId: string) => void;
  onClose: () => void;
}

export function formatFocusSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const FocusTimerBar: React.FC<FocusTimerBarProps> = ({
  timer,
  pendingNotes,
  onStartPause,
  onReset,
  onSelectPreset,
  onSelectLinkedNote,
  onCompleteLinkedNote,
  onClose,
}) => {
  const [selectingTask, setSelectingTask] = useState(false);

  useEffect(() => {
    if (!timer.isOpen) setSelectingTask(false);
  }, [timer.isOpen]);

  if (!timer.isOpen) return null;

  const linkedNote = timer.linkedNoteId
    ? pendingNotes.find((n) => n.id === timer.linkedNoteId) || null
    : null;

  const totalSecs = PRESET_SECONDS[timer.preset];
  const progressPct = Math.min(100, Math.max(0, ((totalSecs - timer.secondsLeft) / totalSecs) * 100));

  return (
    <div className="bg-[#11151d] border-b border-[#222936] px-4 sm:px-6 py-2.5">
      <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Countdown + Preset selector */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2">
            <Timer
              className={`w-4 h-4 flex-shrink-0 ${
                timer.completedSession
                  ? 'text-[#B4FF39]'
                  : timer.isRunning
                  ? 'text-[#5cc8ff]'
                  : 'text-[#8A939E]'
              }`}
            />
            <span className="font-mono text-base font-bold text-[#E8ECEF] tabular-nums">
              {formatFocusSeconds(timer.secondsLeft)}
            </span>
          </div>

          <div className="flex items-center gap-1 bg-[#0D0F12] border border-[#242b38] rounded-lg p-0.5">
            {(['focus25', 'deep50', 'break5'] as FocusPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onSelectPreset(p)}
                className={`px-2 py-0.5 rounded text-[11px] font-mono whitespace-nowrap transition-colors ${
                  timer.preset === p
                    ? 'bg-[#B4FF39]/15 text-[#B4FF39] font-semibold'
                    : 'text-[#8A939E] hover:text-[#E8ECEF]'
                }`}
              >
                {PRESET_LABELS[p]}
              </button>
            ))}
          </div>

          {/* Linked task pill / selector */}
          {pendingNotes.length > 0 && (
            <div className="relative min-w-0">
              {selectingTask ? (
                <select
                  value={timer.linkedNoteId || ''}
                  onChange={(e) => {
                    onSelectLinkedNote(e.target.value || null);
                    setSelectingTask(false);
                  }}
                  onBlur={() => setSelectingTask(false)}
                  autoFocus
                  className="bg-[#0D0F12] border border-[#B4FF39]/50 rounded-lg px-2 py-1 text-xs font-mono text-[#E8ECEF] max-w-[220px] focus:outline-none"
                >
                  <option value="">Sem tarefa associada</option>
                  {pendingNotes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.title}
                    </option>
                  ))}
                </select>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectingTask(true)}
                  className="text-xs font-mono text-[#9AA4B0] hover:text-[#B4FF39] truncate max-w-[180px] sm:max-w-[240px] transition-colors"
                  title="Associar uma tarefa a esta sessão de foco"
                >
                  {linkedNote ? `Foco: ${linkedNote.title}` : '+ Associar tarefa'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5">
          {linkedNote && onCompleteLinkedNote && (
            <button
              type="button"
              onClick={() => onCompleteLinkedNote(linkedNote.id)}
              className="px-2.5 py-1 rounded-lg bg-[#B4FF39]/15 border border-[#B4FF39]/40 text-[#B4FF39] hover:bg-[#B4FF39]/25 text-[11px] font-mono flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              title="Marcar tarefa em foco como concluída"
            >
              <Check className="w-3 h-3" />
              Concluir Tarefa
            </button>
          )}

          <button
            type="button"
            onClick={onStartPause}
            className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              timer.isRunning
                ? 'bg-[#1b2230] border border-[#2f3b52] text-[#E8ECEF] hover:border-[#B4FF39]/50'
                : 'bg-[#B4FF39] text-[#0D0F12] hover:bg-[#c5ff5f]'
            }`}
          >
            {timer.isRunning ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                Pausar
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                {timer.secondsLeft === PRESET_SECONDS[timer.preset] ? 'Iniciar' : 'Retomar'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onReset}
            className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b202b] transition-colors"
            title="Reiniciar temporizador"
            aria-label="Reiniciar temporizador"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b202b] transition-colors"
            title="Fechar barra de foco"
            aria-label="Fechar barra de foco"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subtle progress line */}
      <div className="max-w-4xl mx-auto mt-2 h-0.5 bg-[#1b212d] rounded-full overflow-hidden">
        <div
          className="h-full bg-[#B4FF39] transition-all duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
};
