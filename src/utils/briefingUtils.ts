import { NoteItem, SmartDevice } from '../types';

export interface HomeAnomalyAlert {
  id: string;
  deviceName: string;
  room: string;
  severity: 'high' | 'warn';
  message: string;
}

export interface DailyBriefingData {
  greeting: string;
  pendingCount: number;
  completedTotalCount: number;
  completedTodayCount: number;
  overdueNotes: NoteItem[];
  todayNotes: NoteItem[];
  urgentNotes: NoteItem[];
  topFocusNotes: NoteItem[];
  homeAlerts: HomeAnomalyAlert[];
  spokenScript: string;
  hasUrgency: boolean;
}

function getGreetingPrefix(): string {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 19) return 'Boa tarde';
  return 'Boa noite';
}

export function isSameLocalDay(iso: string, refDate = new Date()): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return (
    d.getFullYear() === refDate.getFullYear() &&
    d.getMonth() === refDate.getMonth() &&
    d.getDate() === refDate.getDate()
  );
}

export function buildDailyBriefing(
  notes: NoteItem[],
  devices: SmartDevice[],
  userName?: string
): DailyBriefingData {
  const now = new Date();
  const nowMs = now.getTime();
  const firstName = (userName || '').trim().split(/\s+/)[0] || 'Luciano';
  const greeting = `${getGreetingPrefix()}, ${firstName}`;

  const pending = notes.filter((n) => !n.completed);
  const completedNotes = notes.filter((n) => n.completed);
  const completedTodayCount = completedNotes.filter((n) =>
    isSameLocalDay(n.dueAt || n.createdAt, now)
  ).length;
  const overdueNotes: NoteItem[] = [];
  const todayNotes: NoteItem[] = [];
  const urgentNotes: NoteItem[] = [];

  for (const note of pending) {
    if (note.priority === 'high') urgentNotes.push(note);
    if (note.dueAt) {
      const dueMs = Date.parse(note.dueAt);
      if (!Number.isNaN(dueMs)) {
        if (dueMs < nowMs) overdueNotes.push(note);
        else if (isSameLocalDay(note.dueAt, now)) todayNotes.push(note);
      }
    }
  }

  overdueNotes.sort((a, b) => Date.parse(a.dueAt || '') - Date.parse(b.dueAt || ''));
  todayNotes.sort((a, b) => Date.parse(a.dueAt || '') - Date.parse(b.dueAt || ''));

  const seenIds = new Set<string>();
  const topFocusNotes: NoteItem[] = [];
  for (const list of [overdueNotes, todayNotes, urgentNotes, pending]) {
    for (const item of list) {
      if (!seenIds.has(item.id)) {
        seenIds.add(item.id);
        topFocusNotes.push(item);
      }
      if (topFocusNotes.length >= 3) break;
    }
    if (topFocusNotes.length >= 3) break;
  }

  const homeAlerts: HomeAnomalyAlert[] = [];
  for (const dev of devices) {
    if (dev.type === 'door' && dev.status === 'unlocked') {
      homeAlerts.push({
        id: `${dev.id}_unlocked`,
        deviceName: dev.name,
        room: dev.room,
        severity: 'high',
        message: `${dev.name} (${dev.room}) está destrancada`,
      });
    }
    if (dev.motionDetected) {
      homeAlerts.push({
        id: `${dev.id}_motion`,
        deviceName: dev.name,
        room: dev.room,
        severity: 'high',
        message: `Movimento detetado em ${dev.name} (${dev.room})`,
      });
    }
    if (dev.status === 'offline' && (dev.type === 'camera' || dev.type === 'alarm' || dev.type === 'door')) {
      homeAlerts.push({
        id: `${dev.id}_offline`,
        deviceName: dev.name,
        room: dev.room,
        severity: 'warn',
        message: `${dev.name} está offline`,
      });
    }
    if (typeof dev.batteryLevel === 'number' && dev.batteryLevel <= 20) {
      homeAlerts.push({
        id: `${dev.id}_battery`,
        deviceName: dev.name,
        room: dev.room,
        severity: 'warn',
        message: `Bateria baixa em ${dev.name} (${dev.batteryLevel}%)`,
      });
    }
  }

  // Spoken script (natural, concise, calm)
  const parts: string[] = [`${greeting}.`];

  if (overdueNotes.length > 0 && todayNotes.length > 0) {
    parts.push(
      `Tens ${overdueNotes.length} ${overdueNotes.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'} e ${todayNotes.length} marcada para hoje.`
    );
  } else if (overdueNotes.length > 0) {
    parts.push(
      `Atenção: tens ${overdueNotes.length} ${overdueNotes.length === 1 ? 'tarefa atrasada' : 'tarefas atrasadas'}, começando por ${overdueNotes[0].title}.`
    );
  } else if (todayNotes.length > 0) {
    parts.push(
      `Para hoje tens ${todayNotes.length} ${todayNotes.length === 1 ? 'tarefa' : 'tarefas'}, a próxima é ${todayNotes[0].title}.`
    );
  } else if (pending.length > 0) {
    parts.push(`Tens ${pending.length} ${pending.length === 1 ? 'tarefa pendente' : 'tarefas pendentes'}, sem prazos atrasados.`);
  } else {
    parts.push('A tua lista de tarefas está limpa neste momento.');
  }

  if (homeAlerts.length > 0) {
    const firstAlert = homeAlerts[0].message;
    parts.push(
      homeAlerts.length === 1
        ? `Na casa inteligente, há um alerta: ${firstAlert}.`
        : `Na casa inteligente, há ${homeAlerts.length} alertas, destacando: ${firstAlert}.`
    );
  } else if (devices.length > 0) {
    parts.push('A casa inteligente está estável e sem alertas.');
  }

  return {
    greeting,
    pendingCount: pending.length,
    completedTotalCount: completedNotes.length,
    completedTodayCount,
    overdueNotes,
    todayNotes,
    urgentNotes,
    topFocusNotes,
    homeAlerts,
    spokenScript: parts.join(' '),
    hasUrgency: overdueNotes.length > 0 || homeAlerts.some((a) => a.severity === 'high'),
  };
}
