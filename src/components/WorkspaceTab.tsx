import React, { useState } from 'react';
import {
  WorkspaceCalendarEvent,
  WorkspaceDriveFile,
  WorkspaceEmailDetail,
  WorkspaceEmailSummary,
} from '../types';
import {
  fetchGmailMessageDetail,
  WorkspaceAuthError,
} from '../utils/workspaceApi';
import {
  Calendar,
  Mail,
  HardDrive,
  RefreshCw,
  Plus,
  Trash2,
  Send,
  ExternalLink,
  Search,
  LogOut,
  MapPin,
  Video,
  Clock,
  ShieldAlert,
  X,
  Check,
  FileText,
  CheckSquare,
} from 'lucide-react';

interface WorkspaceTabProps {
  workspaceToken: string | null;
  connecting: boolean;
  loadingData: boolean;
  errorMsg: string | null;
  events: WorkspaceCalendarEvent[];
  emails: WorkspaceEmailSummary[];
  driveFiles: WorkspaceDriveFile[];
  onConnect: () => Promise<void>;
  onDisconnect: () => void;
  onRefresh: () => Promise<void>;
  onCreateEvent: (input: {
    summary: string;
    startIso: string;
    endIso?: string;
    location?: string;
    description?: string;
  }) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onSendEmail: (input: { to: string; subject: string; body: string }) => Promise<void>;
  onSearchGmail: (query: string) => Promise<void>;
  onSearchDrive: (query: string) => Promise<void>;
  onAskLuci: (prompt: string) => void;
  onSaveEmailAsNote?: (email: WorkspaceEmailDetail) => void;
  onTokenExpired: () => void;
}

type SubTab = 'calendar' | 'gmail' | 'drive';

function formatEventTime(ev: WorkspaceCalendarEvent): string {
  if (!ev.start) return '';
  const start = new Date(ev.start);
  if (Number.isNaN(start.getTime())) return ev.start;
  if (ev.allDay) {
    return start.toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' }) + ' · Dia todo';
  }
  const day = start.toLocaleDateString('pt-PT', { weekday: 'short', day: '2-digit', month: '2-digit' });
  const tStart = start.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const end = ev.end ? new Date(ev.end) : null;
  const tEnd = end && !Number.isNaN(end.getTime())
    ? end.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })
    : '';
  return `${day} · ${tStart}${tEnd ? ` – ${tEnd}` : ''}`;
}

function formatMimeLabel(mime: string): string {
  if (mime.includes('document')) return 'Google Docs';
  if (mime.includes('spreadsheet')) return 'Google Sheets';
  if (mime.includes('presentation')) return 'Google Slides';
  if (mime.includes('folder')) return 'Pasta';
  if (mime.includes('pdf')) return 'PDF';
  if (mime.startsWith('image/')) return 'Imagem';
  return 'Ficheiro';
}

export const WorkspaceTab: React.FC<WorkspaceTabProps> = ({
  workspaceToken,
  connecting,
  loadingData,
  errorMsg,
  events,
  emails,
  driveFiles,
  onConnect,
  onDisconnect,
  onRefresh,
  onCreateEvent,
  onDeleteEvent,
  onSendEmail,
  onSearchGmail,
  onSearchDrive,
  onAskLuci,
  onSaveEmailAsNote,
  onTokenExpired,
}) => {
  const [subTab, setSubTab] = useState<SubTab>('calendar');

  // Calendar Create State & Confirmation Dialog
  const [showEventForm, setShowEventForm] = useState(false);
  const [evSummary, setEvSummary] = useState('');
  const [evStart, setEvStart] = useState('');
  const [evEnd, setEvEnd] = useState('');
  const [evLocation, setEvLocation] = useState('');
  const [evDesc, setEvDesc] = useState('');
  const [pendingEventConfirm, setPendingEventConfirm] = useState<{
    summary: string;
    startIso: string;
    endIso?: string;
    location?: string;
    description?: string;
  } | null>(null);
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState<WorkspaceCalendarEvent | null>(null);

  // Gmail Search, Reader & Compose Confirmation Dialog
  const [gmailQuery, setGmailQuery] = useState('');
  const [selectedEmail, setSelectedEmail] = useState<WorkspaceEmailDetail | null>(null);
  const [loadingEmailDetail, setLoadingEmailDetail] = useState(false);
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [pendingSendConfirm, setPendingSendConfirm] = useState<{
    to: string;
    subject: string;
    body: string;
  } | null>(null);

  // Drive Search
  const [driveQuery, setDriveQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleOpenEmail = async (em: WorkspaceEmailSummary) => {
    if (!workspaceToken) return;
    setLoadingEmailDetail(true);
    try {
      const detail = await fetchGmailMessageDetail(workspaceToken, em.id);
      setSelectedEmail(detail);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        onTokenExpired();
      }
    } finally {
      setLoadingEmailDetail(false);
    }
  };

  if (!workspaceToken) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8 w-full space-y-6">
        <div className="bg-[#14171c] border border-[#262b33] rounded-2xl p-6 sm:p-8 shadow-xl space-y-6">
          <div className="space-y-2">
            <p className="text-[11px] font-mono text-[#B4FF39] uppercase tracking-wider">
              Integração Google Workspace
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[#E8ECEF]">
              Ligar Google Calendar, Gmail & Google Drive
            </h1>
            <p className="text-sm text-[#9AA4B0] leading-relaxed">
              Autorize a ligação na sua conta para a Luci consultar a sua agenda real, ler ou preparar e-mails e pesquisar ficheiros no Google Drive — sempre mediante a sua confirmação antes de criar eventos ou enviar mensagens.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0D0F12] border border-[#242a34] space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E8ECEF]">
                <Calendar className="w-4 h-4 text-[#B4FF39]" />
                Google Calendar
              </div>
              <p className="text-xs text-[#8A939E]">
                Ver reuniões de hoje, próximos eventos e agendar compromissos.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0F12] border border-[#242a34] space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E8ECEF]">
                <Mail className="w-4 h-4 text-[#5cc8ff]" />
                Gmail
              </div>
              <p className="text-xs text-[#8A939E]">
                Ler e resumir mensagens importantes e enviar e-mails após confirmação.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#0D0F12] border border-[#242a34] space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#E8ECEF]">
                <HardDrive className="w-4 h-4 text-[#a78bfa]" />
                Google Drive
              </div>
              <p className="text-xs text-[#8A939E]">
                Procurar documentos e folhas no Drive e abrir com 1 clique.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-[#ff7a6b]/10 border border-[#ff7a6b]/35 text-xs text-[#ff9f94]">
              {errorMsg}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={connecting}
              onClick={onConnect}
              className="inline-flex items-center gap-3 bg-white hover:bg-[#f3f4f6] text-[#1f1f1f] font-medium text-sm px-4 py-2.5 rounded-full border border-[#dadce0] shadow-sm transition-colors disabled:opacity-60"
            >
              <svg className="w-4 h-4 flex-shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
              </svg>
              <span>{connecting ? 'A autenticar...' : 'Sign in with Google'}</span>
            </button>

            <span className="text-xs text-[#8A939E]">
              O token de acesso fica apenas na memória da sessão atual.
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 w-full space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#262b33]">
        <div>
          <p className="text-[11px] font-mono text-[#B4FF39] uppercase tracking-wider">
            Google Workspace Conectado
          </p>
          <h1 className="text-xl font-bold text-[#E8ECEF] mt-0.5">
            Agenda, Gmail & Google Drive
          </h1>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={loadingData}
            onClick={onRefresh}
            className="px-3 py-2 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#B4FF39]/60 text-xs font-mono text-[#E8ECEF] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin text-[#B4FF39]' : ''}`} />
            Atualizar
          </button>
          <button
            type="button"
            onClick={onDisconnect}
            className="px-3 py-2 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#ff7a6b]/50 text-xs font-mono text-[#9AA4B0] hover:text-[#ff7a6b] flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Desligar acesso
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-[#ff7a6b]/10 border border-[#ff7a6b]/35 text-xs text-[#ff9f94]">
          {errorMsg}
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#222833]">
        {(
          [
            { id: 'calendar', label: `Agenda (${events.length})`, icon: Calendar },
            { id: 'gmail', label: `Gmail (${emails.length})`, icon: Mail },
            { id: 'drive', label: `Drive (${driveFiles.length})`, icon: HardDrive },
          ] as Array<{ id: SubTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2.5 text-xs font-mono flex items-center gap-2 border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-[#B4FF39] text-[#B4FF39] font-semibold'
                  : 'border-transparent text-[#8A939E] hover:text-[#E8ECEF]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* CALENDAR PANEL */}
      {subTab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-[#8A939E]">
              Próximos eventos da sua Agenda Google principal.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onAskLuci(
                    'Analisa os meus próximos eventos da Agenda Google e combina com as minhas tarefas pendentes para otimizar o meu dia.'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-[#14171c] border border-[#262b33] hover:border-[#B4FF39]/60 text-xs font-mono text-[#E8ECEF] flex items-center gap-1.5 whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5 text-[#B4FF39]" />
                Planear Dia com a Luci
              </button>
              <button
                type="button"
                onClick={() => setShowEventForm((v) => !v)}
                className="px-3.5 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap hover:bg-[#c8ff63]"
              >
                <Plus className="w-3.5 h-3.5" />
                Novo Evento
              </button>
            </div>
          </div>

          {showEventForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!evSummary.trim() || !evStart) return;
                setPendingEventConfirm({
                  summary: evSummary.trim(),
                  startIso: new Date(evStart).toISOString(),
                  ...(evEnd ? { endIso: new Date(evEnd).toISOString() } : {}),
                  ...(evLocation.trim() ? { location: evLocation.trim() } : {}),
                  ...(evDesc.trim() ? { description: evDesc.trim() } : {}),
                });
              }}
              className="bg-[#14171c] border border-[#B4FF39]/40 rounded-xl p-4 space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Título do Evento
                  </label>
                  <input
                    type="text"
                    required
                    value={evSummary}
                    onChange={(e) => setEvSummary(e.target.value)}
                    placeholder="Ex: Reunião de arquitetura"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Início
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={evStart}
                    onChange={(e) => setEvStart(e.target.value)}
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Fim (opcional, padrão +1h)
                  </label>
                  <input
                    type="datetime-local"
                    value={evEnd}
                    onChange={(e) => setEvEnd(e.target.value)}
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Local (opcional)
                  </label>
                  <input
                    type="text"
                    value={evLocation}
                    onChange={(e) => setEvLocation(e.target.value)}
                    placeholder="Escritório / Google Meet"
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                    Notas (opcional)
                  </label>
                  <input
                    type="text"
                    value={evDesc}
                    onChange={(e) => setEvDesc(e.target.value)}
                    placeholder="Agenda da reunião..."
                    className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEventForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs"
                >
                  Rever & Agendar
                </button>
              </div>
            </form>
          )}

          {events.length === 0 ? (
            <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-8 text-center text-xs font-mono text-[#8A939E]">
              Sem eventos próximos encontrados na sua agenda principal.
            </div>
          ) : (
            <div className="space-y-2.5">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <h3 className="text-sm font-semibold text-[#E8ECEF] truncate">
                      {ev.summary}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono text-[#9AA4B0] tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#B4FF39]">
                        <Clock className="w-3 h-3" />
                        {formatEventTime(ev)}
                      </span>
                      {ev.location && (
                        <span className="inline-flex items-center gap-1 truncate max-w-xs">
                          <MapPin className="w-3 h-3 text-[#8A939E]" />
                          {ev.location}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {ev.hangoutLink && (
                      <a
                        href={ev.hangoutLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-[#5cc8ff]/15 border border-[#5cc8ff]/35 text-[#5cc8ff] text-xs font-mono flex items-center gap-1 whitespace-nowrap"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Meet
                      </a>
                    )}
                    {ev.htmlLink && (
                      <a
                        href={ev.htmlLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 rounded-lg border border-[#262b33] text-[#8A939E] hover:text-[#E8ECEF]"
                        title="Abrir no Google Calendar"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => setPendingDeleteEvent(ev)}
                      className="p-1.5 rounded-lg border border-[#262b33] text-[#8A939E] hover:text-[#ff7a6b] hover:border-[#ff7a6b]/40"
                      title="Eliminar evento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* GMAIL PANEL */}
      {subTab === 'gmail' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2 justify-between">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchGmail(gmailQuery);
              }}
              className="flex items-center gap-2 flex-1 max-w-md"
            >
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#8A939E] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={gmailQuery}
                  onChange={(e) => setGmailQuery(e.target.value)}
                  placeholder="Pesquisar no Gmail (ex: from:banco, fatura)..."
                  className="w-full bg-[#14171c] border border-[#262b33] rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#E8ECEF] hover:border-[#B4FF39]"
              >
                Filtrar
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowComposeModal(true)}
              className="px-3.5 py-2 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:bg-[#c8ff63]"
            >
              <Send className="w-3.5 h-3.5" />
              Escrever E-mail
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              {emails.length === 0 ? (
                <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-8 text-center text-xs font-mono text-[#8A939E]">
                  Nenhum e-mail encontrado.
                </div>
              ) : (
                emails.map((em) => (
                  <button
                    key={em.id}
                    type="button"
                    onClick={() => handleOpenEmail(em)}
                    className={`w-full text-left bg-[#14171c] border rounded-xl p-3.5 transition-colors space-y-1 ${
                      selectedEmail?.id === em.id
                        ? 'border-[#B4FF39]/70 bg-[#171c25]'
                        : 'border-[#262b33] hover:border-[#3c4556]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#E8ECEF] truncate">
                        {em.subject}
                      </span>
                      {em.unread && (
                        <span className="w-2 h-2 rounded-full bg-[#B4FF39] flex-shrink-0" title="Não lido" />
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-[#5cc8ff] truncate">{em.from}</p>
                    <p className="text-xs text-[#8A939E] line-clamp-2">{em.snippet}</p>
                  </button>
                ))
              )}
            </div>

            <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 min-h-[260px] flex flex-col">
              {loadingEmailDetail ? (
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-[#8A939E]">
                  A carregar mensagem...
                </div>
              ) : selectedEmail ? (
                <div className="space-y-3 flex-1 flex flex-col">
                  <div className="border-b border-[#242a35] pb-3 space-y-1">
                    <h3 className="text-sm font-semibold text-[#E8ECEF]">
                      {selectedEmail.subject}
                    </h3>
                    <p className="text-xs font-mono text-[#5cc8ff]">De: {selectedEmail.from}</p>
                    {selectedEmail.date && (
                      <p className="text-[11px] font-mono text-[#8A939E]">{selectedEmail.date}</p>
                    )}
                  </div>
                  <div className="text-xs text-[#E8ECEF]/90 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto flex-1 font-sans">
                    {selectedEmail.bodyText || selectedEmail.snippet}
                  </div>
                  <div className="pt-3 border-t border-[#242a35] flex flex-wrap justify-end gap-2">
                    {onSaveEmailAsNote && (
                      <button
                        type="button"
                        onClick={() => onSaveEmailAsNote(selectedEmail)}
                        className="px-3 py-1.5 rounded-lg bg-[#1b1f26] border border-[#2d3648] hover:border-[#5cc8ff] text-[#E8ECEF] hover:text-[#5cc8ff] text-xs font-mono flex items-center gap-1.5 transition-colors"
                      >
                        <CheckSquare className="w-3.5 h-3.5" />
                        Guardar como Tarefa
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAskLuci(
                          `Resume este e-mail, identifica ações necessárias e cria tarefa se houver prazo:\nAssunto: ${selectedEmail.subject}\nDe: ${selectedEmail.from}\n\n${selectedEmail.bodyText.slice(
                            0,
                            3500
                          )}`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#B4FF39]/15 border border-[#B4FF39]/40 text-[#B4FF39] text-xs font-mono flex items-center gap-1.5 hover:bg-[#B4FF39]/25"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Resumir e Extrair Tarefas
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs font-mono text-[#8A939E] text-center">
                  Seleciona um e-mail na lista para ler o conteúdo completo.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* DRIVE PANEL */}
      {subTab === 'drive' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSearchDrive(driveQuery);
            }}
            className="flex items-center gap-2 max-w-md"
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8A939E] absolute left-3 top-2.5" />
              <input
                type="text"
                value={driveQuery}
                onChange={(e) => setDriveQuery(e.target.value)}
                placeholder="Pesquisar ficheiros no Google Drive..."
                className="w-full bg-[#14171c] border border-[#262b33] rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-[#1b1f26] border border-[#262b33] text-xs font-mono text-[#E8ECEF] hover:border-[#B4FF39]"
            >
              Procurar
            </button>
          </form>

          {driveFiles.length === 0 ? (
            <div className="bg-[#14171c] border border-[#262b33] rounded-xl p-8 text-center text-xs font-mono text-[#8A939E]">
              Nenhum ficheiro encontrado no Google Drive.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {driveFiles.map((f) => (
                <div
                  key={f.id}
                  className="bg-[#14171c] border border-[#262b33] rounded-xl p-4 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-[#a78bfa]/10 border border-[#a78bfa]/30 flex items-center justify-center text-[#a78bfa] shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#E8ECEF] truncate">{f.name}</p>
                      <p className="text-[11px] font-mono text-[#8A939E] truncate">
                        {formatMimeLabel(f.mimeType)}
                        {f.modifiedTime
                          ? ` · ${new Date(f.modifiedTime).toLocaleDateString('pt-PT')}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  {f.webViewLink && (
                    <a
                      href={f.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg border border-[#262b33] hover:border-[#B4FF39] text-xs font-mono text-[#E8ECEF] flex items-center gap-1 shrink-0"
                    >
                      Abrir <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compose Email Modal */}
      {showComposeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowComposeModal(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!mailTo.trim() || !mailSubject.trim() || !mailBody.trim()) return;
              setPendingSendConfirm({
                to: mailTo.trim(),
                subject: mailSubject.trim(),
                body: mailBody.trim(),
              });
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#12161f] border border-[#2b3548] rounded-2xl p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#212838] pb-3">
              <h3 className="text-sm font-semibold text-[#E8ECEF]">Novo E-mail (Gmail)</h3>
              <button
                type="button"
                onClick={() => setShowComposeModal(false)}
                className="text-[#8A939E] hover:text-[#E8ECEF]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  Para
                </label>
                <input
                  type="email"
                  required
                  value={mailTo}
                  onChange={(e) => setMailTo(e.target.value)}
                  placeholder="destinatario@exemplo.com"
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  Assunto
                </label>
                <input
                  type="text"
                  required
                  value={mailSubject}
                  onChange={(e) => setMailSubject(e.target.value)}
                  placeholder="Assunto da mensagem"
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39]"
                />
              </div>
              <div>
                <label className="text-[11px] font-mono text-[#8A939E] uppercase block mb-1">
                  Mensagem
                </label>
                <textarea
                  rows={5}
                  required
                  value={mailBody}
                  onChange={(e) => setMailBody(e.target.value)}
                  placeholder="Escreve a mensagem..."
                  className="w-full bg-[#0D0F12] border border-[#262b33] rounded-lg px-3 py-2 text-xs font-mono text-[#E8ECEF] focus:outline-none focus:border-[#B4FF39] resize-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowComposeModal(false)}
                className="px-3 py-2 rounded-lg border border-[#262b33] text-xs text-[#8A939E]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                Rever & Enviar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL: Calendar Create */}
      {pendingEventConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#12161f] border border-[#f59e0b]/50 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#fbbf24] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#E8ECEF]">
                  Confirmar criação na Agenda Google
                </h3>
                <p className="text-xs text-[#9AA4B0]">
                  Vai ser adicionado o evento <strong className="text-[#E8ECEF]">{pendingEventConfirm.summary}</strong> em{' '}
                  {new Date(pendingEventConfirm.startIso).toLocaleString('pt-PT')}.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingEventConfirm(null)}
                className="px-3.5 py-2 rounded-lg border border-[#262b33] text-xs text-[#9AA4B0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onCreateEvent(pendingEventConfirm);
                    setPendingEventConfirm(null);
                    setShowEventForm(false);
                    setEvSummary('');
                    setEvStart('');
                    setEvEnd('');
                    setEvLocation('');
                    setEvDesc('');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                {submitting ? 'A guardar...' : 'Confirmar Evento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL: Calendar Delete */}
      {pendingDeleteEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#12161f] border border-[#ff7a6b]/50 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#ff7a6b] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#E8ECEF]">
                  Confirmar eliminação de evento
                </h3>
                <p className="text-xs text-[#9AA4B0]">
                  Tens a certeza que queres remover permanentemente o evento{' '}
                  <strong className="text-[#E8ECEF]">{pendingDeleteEvent.summary}</strong> da tua Agenda Google?
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingDeleteEvent(null)}
                className="px-3.5 py-2 rounded-lg border border-[#262b33] text-xs text-[#9AA4B0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onDeleteEvent(pendingDeleteEvent.id);
                    setPendingDeleteEvent(null);
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#ff7a6b] text-[#0D0F12] font-semibold text-xs"
              >
                {submitting ? 'A remover...' : 'Eliminar Evento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EXPLICIT CONFIRMATION MODAL: Gmail Send */}
      {pendingSendConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#12161f] border border-[#f59e0b]/50 rounded-2xl p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-[#fbbf24] shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0">
                <h3 className="text-sm font-semibold text-[#E8ECEF]">
                  Confirmar envio de e-mail
                </h3>
                <p className="text-xs text-[#9AA4B0]">
                  Para: <strong className="text-[#E8ECEF]">{pendingSendConfirm.to}</strong>
                </p>
                <p className="text-xs text-[#9AA4B0]">
                  Assunto: <strong className="text-[#E8ECEF]">{pendingSendConfirm.subject}</strong>
                </p>
                <p className="text-xs text-[#8A939E] bg-[#0D0F12] border border-[#242a34] rounded-lg p-2.5 max-h-28 overflow-y-auto whitespace-pre-wrap">
                  {pendingSendConfirm.body}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingSendConfirm(null)}
                className="px-3.5 py-2 rounded-lg border border-[#262b33] text-xs text-[#9AA4B0]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onSendEmail(pendingSendConfirm);
                    setPendingSendConfirm(null);
                    setShowComposeModal(false);
                    setMailTo('');
                    setMailSubject('');
                    setMailBody('');
                  } finally {
                    setSubmitting(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'A enviar...' : 'Confirmar & Enviar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
