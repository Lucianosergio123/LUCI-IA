import React, { useMemo, useState } from 'react';
import { NoteItem, NoteRecurrence } from '../types';
import {
  CheckSquare,
  Square,
  Plus,
  Trash2,
  Search,
  Tag,
  Download,
  Check,
  X,
  Clock,
  Repeat,
  AlertTriangle,
  Pencil,
  Bell,
  Timer,
  Moon,
  Calendar,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { isSameLocalDay } from '../utils/briefingUtils';

interface NotesTabProps {
  notes: NoteItem[];
  onAddNote: (note: Omit<NoteItem, 'id' | 'createdAt'>) => void;
  onUpdateNote?: (note: NoteItem) => void;
  onToggleComplete: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onClearCompleted: () => void;
  onStartFocusTask?: (noteId: string) => void;
  onAskDailyWrapUp?: () => void;
  workspaceConnected?: boolean;
  onScheduleInCalendar?: (note: NoteItem) => Promise<void>;
}

type TemporalFilter = 'all' | 'pending' | 'today' | 'overdue';

function toLocalDateTimeInput(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getDueStatus(note: NoteItem, nowMs: number): 'none' | 'completed' | 'overdue' | 'today' | 'upcoming' {
  if (note.completed) return 'completed';
  if (!note.dueAt) return 'none';
  const dueMs = Date.parse(note.dueAt);
  if (Number.isNaN(dueMs)) return 'none';
  if (dueMs < nowMs) return 'overdue';
  const now = new Date(nowMs);
  const due = new Date(dueMs);
  if (
    now.getFullYear() === due.getFullYear() &&
    now.getMonth() === due.getMonth() &&
    now.getDate() === due.getDate()
  ) {
    return 'today';
  }
  return 'upcoming';
}

function formatDueLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    now.getFullYear() === d.getFullYear() &&
    now.getMonth() === d.getMonth() &&
    now.getDate() === d.getDate();
  const timeStr = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return `Hoje · ${timeStr}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (
    tomorrow.getFullYear() === d.getFullYear() &&
    tomorrow.getMonth() === d.getMonth() &&
    tomorrow.getDate() === d.getDate()
  ) {
    return `Amanhã · ${timeStr}`;
  }
  return d.toLocaleString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const RECURRENCE_LABELS: Record<NoteRecurrence, string> = {
  none: 'Sem repetição',
  daily: 'Diária',
  weekly: 'Semanal',
  monthly: 'Mensal',
};

export const NotesTab: React.FC<NotesTabProps> = ({
  notes,
  onAddNote,
  onUpdateNote,
  onToggleComplete,
  onDeleteNote,
  onClearCompleted,
  onStartFocusTask,
  onAskDailyWrapUp,
  workspaceConnected = false,
  onScheduleInCalendar,
}) => {
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState<string>('all');
  const [temporalFilter, setTemporalFilter] = useState<TemporalFilter>('all');
  const [showCompleted, setShowCompleted] = useState<boolean>(true);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);

  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formCat, setFormCat] = useState('Geral');
  const [formPriority, setFormPriority] = useState<NoteItem['priority']>('normal');
  const [formDueAt, setFormDueAt] = useState('');
  const [formRecurrence, setFormRecurrence] = useState<NoteRecurrence>('none');
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pendingCalendarNote, setPendingCalendarNote] = useState<NoteItem | null>(null);
  const [schedulingCal, setSchedulingCal] = useState(false);

  const handleEnableNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotifPerm(result);
    } catch {}
  };

  const nowMs = Date.now();

  const stats = useMemo(() => {
    let overdue = 0;
    let today = 0;
    let pending = 0;
    let completedToday = 0;
    const refNow = new Date(nowMs);
    for (const n of notes) {
      if (n.completed) {
        if (isSameLocalDay(n.dueAt || n.createdAt, refNow)) completedToday += 1;
      } else {
        pending += 1;
      }
      const st = getDueStatus(n, nowMs);
      if (st === 'overdue') overdue += 1;
      if (st === 'today') today += 1;
    }
    const todayScopeTotal = completedToday + today + overdue;
    const progressPct =
      todayScopeTotal > 0 ? Math.round((completedToday / todayScopeTotal) * 100) : notes.length > 0 ? Math.round(((notes.length - pending) / notes.length) * 100) : 0;
    return { overdue, today, pending, completedToday, progressPct };
  }, [notes, nowMs]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = notes.filter((n) => {
      const matchesSearch =
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q);
      const matchesPriority = filterPriority === 'all' || n.priority === filterPriority;
      const matchesCompleted = showCompleted ? true : !n.completed;
      const st = getDueStatus(n, nowMs);
      const matchesTemporal =
        temporalFilter === 'all'
          ? true
          : temporalFilter === 'pending'
          ? !n.completed
          : temporalFilter === 'today'
          ? st === 'today'
          : st === 'overdue';
      return matchesSearch && matchesPriority && matchesCompleted && matchesTemporal;
    });

    return [...list].sort((a, b) => {
      if (Boolean(a.completed) !== Boolean(b.completed)) return a.completed ? 1 : -1;
      const aDue = a.dueAt ? Date.parse(a.dueAt) : Infinity;
      const bDue = b.dueAt ? Date.parse(b.dueAt) : Infinity;
      if (aDue !== bDue) return aDue - bDue;
      return Date.parse(b.createdAt) - Date.parse(a.createdAt);
    });
  }, [notes, search, filterPriority, showCompleted, temporalFilter, nowMs]);

  const openCreateForm = () => {
    setEditingNote(null);
    setFormTitle('');
    setFormContent('');
    setFormCat('Geral');
    setFormPriority('normal');
    setFormDueAt('');
    setFormRecurrence('none');
    setIsFormOpen(true);
  };

  const openEditForm = (note: NoteItem) => {
    setEditingNote(note);
    setFormTitle(note.title);
    setFormContent(note.content);
    setFormCat(note.category || 'Geral');
    setFormPriority(note.priority);
    setFormDueAt(toLocalDateTimeInput(note.dueAt));
    setFormRecurrence(note.recurrence || 'none');
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const dueIso = formDueAt ? new Date(formDueAt).toISOString() : undefined;
    const rec = formRecurrence !== 'none' ? formRecurrence : undefined;

    if (editingNote && onUpdateNote) {
      onUpdateNote({
        ...editingNote,
        title: formTitle.trim(),
        content: formContent.trim(),
        category: formCat.trim() || 'Geral',
        priority: formPriority,
        dueAt: dueIso,
        recurrence: rec,
      });
    } else {
      onAddNote({
        title: formTitle.trim(),
        content: formContent.trim(),
        category: formCat.trim() || 'Geral',
        priority: formPriority,
        completed: false,
        ...(dueIso ? { dueAt: dueIso } : {}),
        ...(rec ? { recurrence: rec } : {}),
      });
      confetti({ particleCount: 25, spread: 50, origin: { y: 0.8 } });
    }

    setIsFormOpen(false);
    setEditingNote(null);
  };

  const handleToggle = (id: string, wasCompleted?: boolean) => {
    onToggleComplete(id);
    if (!wasCompleted) {
      confetti({ particleCount: 40, spread: 70, origin: { y: 0.7 } });
    }
  };

  const handleExportMarkdown = () => {
    const text = notes
      .map(
        (n) =>
          `### [${n.completed ? 'x' : ' '}] ${n.title} (${n.category} - Prioridade: ${n.priority}${
            n.dueAt ? ` - Prazo: ${new Date(n.dueAt).toLocaleString('pt-PT')}` : ''
          })\n${n.content}\n*Criado em: ${new Date(n.createdAt).toLocaleString('pt-PT')}*\n`
      )
      .join('\n---\n\n');

    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luci-notas-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedCount = notes.filter((n) => n.completed).length;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 w-full space-y-6">
      {/* Top Banner */}
      <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-[#B4FF39]/10 border border-[#B4FF39]/20 flex items-center justify-center text-[#B4FF39]">
              <CheckSquare className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[#E8ECEF] flex items-center gap-2 flex-wrap">
                Notas & Tarefas
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#B4FF39]/15 text-[#B4FF39] border border-[#B4FF39]/30 font-mono">
                  {stats.pending} pendente(s)
                </span>
                {stats.overdue > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#ff7a6b]/15 text-[#ff7a6b] border border-[#ff7a6b]/30 font-mono">
                    {stats.overdue} atrasada(s)
                  </span>
                )}
                {stats.today > 0 && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#38bdf8]/15 text-[#38bdf8] border border-[#38bdf8]/30 font-mono">
                    {stats.today} hoje
                  </span>
                )}
              </h1>
              <p className="text-xs text-[#8A939E] mt-0.5">
                Gere prazos e lembretes por voz com a Luci (ex.: &ldquo;conclui a tarefa X&rdquo; ou &ldquo;adia para amanhã às 15h&rdquo;).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {notifPerm === 'default' && (
              <button
                onClick={handleEnableNotifications}
                className="px-3 py-2 rounded-xl bg-[#1b1f26] border border-[#38bdf8]/40 text-xs font-mono text-[#38bdf8] hover:bg-[#38bdf8]/10 transition-colors flex items-center gap-1.5 whitespace-nowrap"
                title="Ativar alertas de prazo no sistema"
              >
                <Bell className="w-3.5 h-3.5" />
                Ativar Alertas
              </button>
            )}
            {onAskDailyWrapUp && notes.length > 0 && (
              <button
                type="button"
                onClick={onAskDailyWrapUp}
                className="px-3 py-2 rounded-xl bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#E8ECEF] hover:border-[#B4FF39]/60 hover:text-[#B4FF39] transition-colors flex items-center gap-1.5 whitespace-nowrap"
                title="Pedir à Luci o resumo do fim do dia e reagendamento de atrasos"
              >
                <Moon className="w-3.5 h-3.5" />
                Fecho do Dia
              </button>
            )}
            <button
              onClick={handleExportMarkdown}
              disabled={notes.length === 0}
              className="px-3 py-2 rounded-xl bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] hover:border-[#8A939E] transition-colors flex items-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              title="Exportar notas em Markdown"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
            <button
              onClick={openCreateForm}
              className="px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs tracking-wide flex items-center gap-1.5 hover:bg-[#c4ff5a] transition-all shadow-lg shadow-[#B4FF39]/10 active:scale-95 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nova Tarefa
            </button>
          </div>
        </div>

        {notes.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#222731] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 text-xs font-mono text-[#9AA4B0] tabular-nums">
              <span>Progresso: {stats.progressPct}%</span>
              <span aria-hidden="true">·</span>
              <span>{stats.completedToday} concluída(s) hoje</span>
            </div>
            <div className="w-full sm:w-56 h-1.5 bg-[#0D0F12] rounded-full overflow-hidden border border-[#242a35]">
              <div
                className="h-full bg-[#B4FF39] transition-all duration-300"
                style={{ width: `${stats.progressPct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Note Form */}
      {isFormOpen && (
        <form
          onSubmit={handleSave}
          className="bg-[#14171c] border border-[#B4FF39]/40 rounded-2xl p-5 space-y-4 animate-rise shadow-2xl"
        >
          <div className="flex items-center justify-between pb-2 border-b border-[#262b33]">
            <h3 className="text-sm font-semibold text-[#E8ECEF] flex items-center gap-2">
              {editingNote ? (
                <Pencil className="w-4 h-4 text-[#B4FF39]" />
              ) : (
                <Plus className="w-4 h-4 text-[#B4FF39]" />
              )}
              {editingNote ? 'Editar Nota ou Tarefa' : 'Criar Nova Nota ou Tarefa'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditingNote(null);
              }}
              className="text-[#8A939E] hover:text-[#E8ECEF]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Título
              </label>
              <input
                type="text"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ex: Ligar para fornecedor amanhã às 10h"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                required
                autoFocus
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Prioridade
              </label>
              <select
                value={formPriority}
                onChange={(e) => setFormPriority(e.target.value as NoteItem['priority'])}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="low">Baixa</option>
                <option value="normal">Normal</option>
                <option value="high">Alta / Urgente</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Categoria
              </label>
              <input
                type="text"
                value={formCat}
                onChange={(e) => setFormCat(e.target.value)}
                placeholder="Ex: Trabalho, Pessoal, Casa"
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Prazo (data e hora)
              </label>
              <input
                type="datetime-local"
                value={formDueAt}
                onChange={(e) => setFormDueAt(e.target.value)}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            </div>
            <div>
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Repetição
              </label>
              <select
                value={formRecurrence}
                onChange={(e) => setFormRecurrence(e.target.value as NoteRecurrence)}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              >
                <option value="none">Sem repetição</option>
                <option value="daily">Diária</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensal</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                Detalhes ou Conteúdo
              </label>
              <textarea
                value={formContent}
                onChange={(e) => setFormContent(e.target.value)}
                placeholder="Descrição detalhada..."
                rows={3}
                className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39] resize-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setIsFormOpen(false);
                setEditingNote(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E] hover:text-[#E8ECEF]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs hover:bg-[#c4ff5a] flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              {editingNote ? 'Guardar Alterações' : 'Guardar Tarefa'}
            </button>
          </div>
        </form>
      )}

      {/* Temporal Filter Pills + Search Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `Todas (${notes.length})` },
              { id: 'pending', label: `Pendentes (${stats.pending})` },
              { id: 'today', label: `Hoje (${stats.today})` },
              { id: 'overdue', label: `Atrasadas (${stats.overdue})` },
            ] as Array<{ id: TemporalFilter; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setTemporalFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                temporalFilter === tab.id
                  ? tab.id === 'overdue' && stats.overdue > 0
                    ? 'bg-[#ff7a6b]/15 border-[#ff7a6b]/40 text-[#ff7a6b]'
                    : 'bg-[#B4FF39]/15 border-[#B4FF39]/40 text-[#B4FF39]'
                  : 'bg-[#14171c] border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#8A939E] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar notas e tarefas..."
              className="w-full bg-[#14171c] border border-[#262b33] rounded-xl pl-9 pr-3 py-2 text-xs font-mono text-[#E8ECEF] placeholder-[#8A939E] focus:outline-none focus:border-[#B4FF39]"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="bg-[#14171c] border border-[#262b33] rounded-lg px-3 py-1.5 text-xs font-mono text-[#8A939E] focus:outline-none focus:border-[#B4FF39]"
            >
              <option value="all">Todas as prioridades</option>
              <option value="high">Alta prioridade</option>
              <option value="normal">Normal</option>
              <option value="low">Baixa</option>
            </select>

            <button
              onClick={() => setShowCompleted(!showCompleted)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors ${
                showCompleted
                  ? 'bg-[#1b1f26] border-[#38404c] text-[#E8ECEF]'
                  : 'bg-[#14171c] border-[#262b33] text-[#8A939E]'
              }`}
            >
              {showCompleted ? 'Ver concluídas' : 'Ocultar concluídas'}
            </button>
          </div>
        </div>
      </div>

      {/* Notes List */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-[#14171c]/50 border border-[#262b33] rounded-2xl p-8 text-center">
            <CheckSquare className="w-8 h-8 text-[#8A939E] mx-auto mb-3 opacity-50" />
            <p className="text-sm font-semibold text-[#E8ECEF]">Nenhuma nota ou tarefa encontrada</p>
            <p className="text-xs text-[#8A939E] mt-1 max-w-sm mx-auto">
              Pede à Luci no chat: &ldquo;Lembra-me de ligar ao cliente amanhã às 10h&rdquo; ou cria uma no botão acima.
            </p>
          </div>
        ) : (
          filtered.map((note) => {
            const isHigh = note.priority === 'high';
            const dueStatus = getDueStatus(note, nowMs);
            const isOverdue = dueStatus === 'overdue';
            const isToday = dueStatus === 'today';

            return (
              <div
                key={note.id}
                className={`bg-[#14171c] border rounded-xl p-4 transition-all group flex items-start gap-3.5 ${
                  note.completed
                    ? 'border-[#262b33] opacity-60 bg-[#0e1014]'
                    : isOverdue || isHigh
                    ? 'border-[#ff7a6b]/45 hover:border-[#ff7a6b]'
                    : isToday
                    ? 'border-[#38bdf8]/40 hover:border-[#38bdf8]'
                    : 'border-[#262b33] hover:border-[#38404c]'
                }`}
              >
                <button
                  onClick={() => handleToggle(note.id, note.completed)}
                  className="mt-0.5 text-[#B4FF39] hover:scale-110 transition-transform flex-shrink-0"
                  title={note.completed ? 'Marcar como pendente' : 'Marcar como concluída'}
                >
                  {note.completed ? (
                    <CheckSquare className="w-5 h-5 text-[#B4FF39]" />
                  ) : (
                    <Square className="w-5 h-5 text-[#8A939E] hover:text-[#B4FF39]" />
                  )}
                </button>

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3
                      className={`text-sm font-medium ${
                        note.completed ? 'line-through text-[#8A939E]' : 'text-[#E8ECEF]'
                      }`}
                    >
                      {note.title}
                    </h3>

                    {note.category && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#1b1f26] text-[#8A939E] border border-[#262b33] flex items-center gap-1">
                        <Tag className="w-2.5 h-2.5" />
                        {note.category}
                      </span>
                    )}

                    {isHigh && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ff7a6b]/15 text-[#ff7a6b] border border-[#ff7a6b]/30">
                        Urgente
                      </span>
                    )}

                    {note.dueAt && (
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded border flex items-center gap-1 ${
                          note.completed
                            ? 'bg-[#1b1f26] text-[#8A939E] border-[#262b33]'
                            : isOverdue
                            ? 'bg-[#ff7a6b]/15 text-[#ff7a6b] border-[#ff7a6b]/30'
                            : isToday
                            ? 'bg-[#38bdf8]/15 text-[#38bdf8] border-[#38bdf8]/30'
                            : 'bg-[#1b1f26] text-[#E8ECEF]/80 border-[#262b33]'
                        }`}
                      >
                        {isOverdue ? (
                          <AlertTriangle className="w-2.5 h-2.5" />
                        ) : (
                          <Clock className="w-2.5 h-2.5" />
                        )}
                        {isOverdue ? `Atrasada · ${formatDueLabel(note.dueAt)}` : formatDueLabel(note.dueAt)}
                      </span>
                    )}

                    {note.recurrence && note.recurrence !== 'none' && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#B4FF39]/10 text-[#B4FF39] border border-[#B4FF39]/25 flex items-center gap-1">
                        <Repeat className="w-2.5 h-2.5" />
                        {RECURRENCE_LABELS[note.recurrence]}
                      </span>
                    )}

                    <span className="text-[10px] font-mono text-[#8A939E] ml-auto">
                      {new Date(note.createdAt).toLocaleDateString('pt-PT')}
                    </span>
                  </div>

                  {note.content && (
                    <p
                      className={`text-xs font-mono leading-relaxed break-words ${
                        note.completed ? 'text-[#8A939E]/70' : 'text-[#8A939E]'
                      }`}
                    >
                      {note.content}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-shrink-0">
                  {onScheduleInCalendar && !note.completed && workspaceConnected && (
                    <button
                      type="button"
                      onClick={() => setPendingCalendarNote(note)}
                      className="p-1.5 text-[#8A939E] hover:text-[#B4FF39] rounded hover:bg-[#1b1f26] opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Agendar na Agenda Google"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onStartFocusTask && !note.completed && (
                    <button
                      type="button"
                      onClick={() => onStartFocusTask(note.id)}
                      className="p-1.5 text-[#8A939E] hover:text-[#5cc8ff] rounded hover:bg-[#1b1f26] opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Iniciar sessão de foco nesta tarefa"
                    >
                      <Timer className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onUpdateNote && (
                    <button
                      onClick={() => openEditForm(note)}
                      className="p-1.5 text-[#8A939E] hover:text-[#B4FF39] rounded hover:bg-[#1b1f26] opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Editar nota"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    onClick={() => onDeleteNote(note.id)}
                    className="p-1.5 text-[#8A939E] hover:text-[#ff7a6b] rounded hover:bg-[#1b1f26] opacity-80 sm:opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Eliminar nota"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {completedCount > 0 && (
        <div className="flex justify-between items-center pt-4 border-t border-[#262b33]">
          <span className="text-xs font-mono text-[#8A939E]">
            {completedCount} tarefa(s) concluída(s)
          </span>
          <button
            onClick={onClearCompleted}
            className="text-xs font-mono text-[#8A939E] hover:text-[#ff7a6b] transition-colors"
          >
            Limpar concluídas
          </button>
        </div>
      )}
      {pendingCalendarNote && onScheduleInCalendar && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !schedulingCal && setPendingCalendarNote(null)}
        >
          <div
            className="w-full max-w-md bg-[#12161f] border border-[#f59e0b]/45 rounded-2xl p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <Calendar className="w-5 h-5 text-[#B4FF39] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-[#E8ECEF]">
                  Confirmar Agendamento na Agenda Google
                </h3>
                <p className="text-xs text-[#9AA4B0] mt-1">
                  Vai ser criado o evento <strong className="text-[#E8ECEF]">{pendingCalendarNote.title}</strong>
                  {pendingCalendarNote.dueAt
                    ? ` para ${new Date(pendingCalendarNote.dueAt).toLocaleString('pt-PT')}`
                    : ' na próxima hora disponível'}
                  .
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={schedulingCal}
                onClick={() => setPendingCalendarNote(null)}
                className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={schedulingCal}
                onClick={async () => {
                  const target = pendingCalendarNote;
                  setSchedulingCal(true);
                  try {
                    await onScheduleInCalendar(target);
                    setPendingCalendarNote(null);
                  } finally {
                    setSchedulingCal(false);
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                {schedulingCal ? 'A agendar...' : 'Confirmar Evento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
