import React, { useEffect, useMemo, useState } from 'react';
import {
  Conversation,
  HomeActionLog,
  MemoryEntry,
  NoteItem,
  SmartDevice,
  WorkspaceCalendarEvent,
  WorkspaceEmailSummary,
  WorkspaceDriveFile,
} from '../types';
import {
  Search,
  X,
  MessageSquare,
  CheckSquare,
  Brain,
  Home,
  ArrowRight,
  Clock,
  Calendar,
  Mail,
  HardDrive,
} from 'lucide-react';

type SearchScope = 'all' | 'conversations' | 'notes' | 'memories' | 'home' | 'workspace';

interface CommandPaletteModalProps {
  isOpen: boolean;
  isOwner: boolean;
  isAuthenticated?: boolean;
  hasSurveillanceAccess?: boolean;
  conversations: Conversation[];
  notes: NoteItem[];
  memories: MemoryEntry[];
  smartDevices: SmartDevice[];
  homeLogs: HomeActionLog[];
  workspaceEvents?: WorkspaceCalendarEvent[];
  workspaceEmails?: WorkspaceEmailSummary[];
  workspaceDriveFiles?: WorkspaceDriveFile[];
  onClose: () => void;
  onSelectConversation: (conversationId: string) => void;
  onNavigateTab: (tab: 'chat' | 'smarthome' | 'memory' | 'notes' | 'workspace' | 'settings') => void;
}

interface SearchResultItem {
  id: string;
  scope: Exclude<SearchScope, 'all'> | 'calendar' | 'gmail' | 'drive';
  title: string;
  subtitle: string;
  meta: string;
  onSelect: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  isOpen,
  isOwner,
  isAuthenticated = false,
  hasSurveillanceAccess = false,
  conversations,
  notes,
  memories,
  smartDevices,
  homeLogs,
  workspaceEvents = [],
  workspaceEmails = [],
  workspaceDriveFiles = [],
  onClose,
  onSelectConversation,
  onNavigateTab,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setScope('all');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items: SearchResultItem[] = [];

    if (scope === 'all' || scope === 'conversations') {
      for (const conv of conversations) {
        if (conv.messages.length === 0 && !conv.title) continue;
        const matchedMsg = q
          ? conv.messages.find((m) => m.content.toLowerCase().includes(q))
          : conv.messages[conv.messages.length - 1];
        const titleMatch = conv.title.toLowerCase().includes(q);
        if (!q || titleMatch || matchedMsg) {
          const snippet = matchedMsg
            ? matchedMsg.content.replace(/\s+/g, ' ').slice(0, 95)
            : `${conv.messages.length} mensagens`;
          items.push({
            id: `conv_${conv.id}`,
            scope: 'conversations',
            title: conv.title || 'Conversa sem título',
            subtitle: snippet,
            meta: `Conversa · ${conv.messages.length} msg · ${new Date(conv.updatedAt).toLocaleDateString('pt-PT')}`,
            onSelect: () => {
              onSelectConversation(conv.id);
              onNavigateTab('chat');
              onClose();
            },
          });
        }
      }
    }

    if ((isOwner || isAuthenticated) && (scope === 'all' || scope === 'notes')) {
      for (const note of notes) {
        const hay = `${note.title} ${note.content} ${note.category}`.toLowerCase();
        if (!q || hay.includes(q)) {
          const dueText = note.dueAt
            ? `Prazo ${new Date(note.dueAt).toLocaleString('pt-PT', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}`
            : 'Sem prazo';
          items.push({
            id: `note_${note.id}`,
            scope: 'notes',
            title: note.title,
            subtitle: note.content || note.category,
            meta: `${note.completed ? 'Concluída' : 'Pendente'} · ${note.category} · ${dueText}`,
            onSelect: () => {
              onNavigateTab('notes');
              onClose();
            },
          });
        }
      }
    }

    if ((isOwner || isAuthenticated) && (scope === 'all' || scope === 'memories')) {
      for (const mem of memories) {
        const hay = `${mem.key} ${mem.value} ${mem.category}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            id: `mem_${mem.id}`,
            scope: 'memories',
            title: mem.key,
            subtitle: mem.value,
            meta: `Memória · ${mem.category} · ${new Date(mem.updatedAt).toLocaleDateString('pt-PT')}`,
            onSelect: () => {
              onNavigateTab('memory');
              onClose();
            },
          });
        }
      }
    }

    if ((isOwner || hasSurveillanceAccess) && (scope === 'all' || scope === 'home')) {
      for (const dev of smartDevices) {
        const hay = `${dev.name} ${dev.room} ${dev.type} ${dev.status}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            id: `dev_${dev.id}`,
            scope: 'home',
            title: `${dev.name} (${dev.room})`,
            subtitle: `Estado atual: ${dev.status}${
              typeof dev.temperature === 'number' ? ` · ${dev.temperature}°C` : ''
            }${typeof dev.brightness === 'number' ? ` · ${dev.brightness}%` : ''}`,
            meta: `Dispositivo · ${dev.type}`,
            onSelect: () => {
              onNavigateTab('smarthome');
              onClose();
            },
          });
        }
      }

      if (q) {
        for (const log of homeLogs.slice(0, 20)) {
          const hay = `${log.deviceName} ${log.action} ${log.detail}`.toLowerCase();
          if (hay.includes(q)) {
            items.push({
              id: `log_${log.id}`,
              scope: 'home',
              title: `${log.deviceName} — ${log.action}`,
              subtitle: log.detail || `Por ${log.actor}`,
              meta: `Histórico Casa · ${new Date(log.createdAt).toLocaleString('pt-PT', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })}`,
              onSelect: () => {
                onNavigateTab('smarthome');
                onClose();
              },
            });
          }
        }
      }
    }

    if (isOwner && (scope === 'all' || scope === 'workspace')) {
      for (const ev of workspaceEvents) {
        const hay = `${ev.summary} ${ev.location || ''} ${ev.description || ''}`.toLowerCase();
        if (!q || hay.includes(q)) {
          const whenStr = ev.start
            ? new Date(ev.start).toLocaleString('pt-PT', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
              })
            : 'Evento';
          items.push({
            id: `wscal_${ev.id}`,
            scope: 'calendar',
            title: ev.summary,
            subtitle: ev.location || ev.description || 'Agenda Google',
            meta: `Google Calendar · ${whenStr}`,
            onSelect: () => {
              onNavigateTab('workspace');
              onClose();
            },
          });
        }
      }

      for (const em of workspaceEmails) {
        const hay = `${em.subject} ${em.from} ${em.snippet}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            id: `wsmail_${em.id}`,
            scope: 'gmail',
            title: em.subject,
            subtitle: em.snippet || em.from,
            meta: `Gmail · ${em.from}`,
            onSelect: () => {
              onNavigateTab('workspace');
              onClose();
            },
          });
        }
      }

      for (const f of workspaceDriveFiles) {
        const hay = `${f.name} ${f.mimeType}`.toLowerCase();
        if (!q || hay.includes(q)) {
          items.push({
            id: `wsdrv_${f.id}`,
            scope: 'drive',
            title: f.name,
            subtitle: 'Abrir ficheiro do Google Drive',
            meta: `Google Drive${
              f.modifiedTime
                ? ` · ${new Date(f.modifiedTime).toLocaleDateString('pt-PT')}`
                : ''
            }`,
            onSelect: () => {
              if (f.webViewLink) {
                window.open(f.webViewLink, '_blank', 'noopener,noreferrer');
              } else {
                onNavigateTab('workspace');
              }
              onClose();
            },
          });
        }
      }
    }

    return items.slice(0, 35);
  }, [
    query,
    scope,
    isOwner,
    conversations,
    notes,
    memories,
    smartDevices,
    homeLogs,
    workspaceEvents,
    workspaceEmails,
    workspaceDriveFiles,
    onSelectConversation,
    onNavigateTab,
    onClose,
  ]);

  if (!isOpen) return null;

  const availableScopes: Array<{ id: SearchScope; label: string }> = [
    { id: 'all', label: 'Tudo' },
    { id: 'conversations', label: 'Conversas' },
    ...((isOwner || isAuthenticated)
      ? [
          { id: 'notes' as const, label: 'Tarefas' },
          { id: 'memories' as const, label: 'Memórias' },
        ]
      : []),
    ...((isOwner || hasSurveillanceAccess) ? [{ id: 'home' as const, label: 'Vigilância & Casa' }] : []),
    ...(isOwner ? [{ id: 'workspace' as const, label: 'Google Workspace' }] : []),
  ];

  const getScopeIcon = (itemScope: SearchResultItem['scope']) => {
    if (itemScope === 'conversations') return <MessageSquare className="w-4 h-4 text-[#38bdf8]" />;
    if (itemScope === 'notes') return <CheckSquare className="w-4 h-4 text-[#B4FF39]" />;
    if (itemScope === 'memories') return <Brain className="w-4 h-4 text-[#a78bfa]" />;
    if (itemScope === 'calendar') return <Calendar className="w-4 h-4 text-[#B4FF39]" />;
    if (itemScope === 'gmail') return <Mail className="w-4 h-4 text-[#5cc8ff]" />;
    if (itemScope === 'drive') return <HardDrive className="w-4 h-4 text-[#a78bfa]" />;
    return <Home className="w-4 h-4 text-[#f59e0b]" />;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start justify-center pt-14 sm:pt-20 px-4 pb-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Pesquisa Global"
    >
      <div
        className="w-full max-w-2xl bg-[#12151d] border border-[#262b33] rounded-2xl shadow-2xl overflow-hidden animate-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#202632]">
          <Search className="w-4 h-4 text-[#B4FF39] flex-shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isOwner
                ? 'Pesquisar em conversas, tarefas, memórias, casa e Google Workspace...'
                : 'Pesquisar nas conversas desta sessão...'
            }
            className="flex-1 bg-transparent text-sm text-[#E8ECEF] placeholder-[#8A939E] focus:outline-none"
            autoFocus
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b202b] transition-colors"
            aria-label="Fechar pesquisa"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-[#1d232e] flex items-center gap-1.5 overflow-x-auto bg-[#0e1117]">
          {availableScopes.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setScope(s.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                scope === s.id
                  ? 'bg-[#B4FF39] text-[#0D0F12] font-semibold'
                  : 'text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#181d27]'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="max-h-[55vh] overflow-y-auto divide-y divide-[#1b202b]">
          {results.length === 0 ? (
            <div className="py-12 px-4 text-center">
              <Clock className="w-7 h-7 text-[#8A939E] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium text-[#E8ECEF]">Nenhum resultado encontrado</p>
              <p className="text-xs text-[#8A939E] mt-1">
                Experimenta outros termos ou muda o filtro acima.
              </p>
            </div>
          ) : (
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={item.onSelect}
                className="w-full px-4 py-3 text-left hover:bg-[#181c26] transition-colors flex items-center justify-between gap-3 group"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex-shrink-0">{getScopeIcon(item.scope)}</div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#E8ECEF] truncate group-hover:text-[#B4FF39] transition-colors">
                      {item.title}
                    </p>
                    {item.subtitle && (
                      <p className="text-xs text-[#9AA4B0] truncate mt-0.5">{item.subtitle}</p>
                    )}
                    <p className="text-[11px] font-mono text-[#8A939E] tabular-nums mt-1 truncate">
                      {item.meta}
                    </p>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#8A939E] group-hover:text-[#B4FF39] flex-shrink-0 transition-colors" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
