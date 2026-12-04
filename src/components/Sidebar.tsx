import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Conversation, AuthUser } from '../types';
import {
  MessageSquare,
  Plus,
  Brain,
  CheckSquare,
  Settings,
  Trash2,
  Pin,
  Edit2,
  Search,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  LogIn,
  LogOut,
  User as UserIcon,
  Home,
  Calendar,
  FolderOpen,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { OrbCanvas } from './OrbCanvas';

export type ActiveTab = 'chat' | 'smarthome' | 'memory' | 'notes' | 'workspace' | 'settings';

interface SidebarProps {
  conversations: Conversation[];
  activeConversationId: string;
  activeTab: ActiveTab;
  memoryCount: number;
  noteCount: number;
  smartHomeDeviceCount: number;
  isOwner: boolean;
  hasSurveillanceAccess: boolean;
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: ActiveTab) => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, newTitle: string) => void;
  onTogglePin: (id: string) => void;
  user: AuthUser | null;
  authLoading: boolean;
  authError?: string | null;
  onLogin: () => void;
  onLogout: () => void;
  onOpenPlanModal: () => void;
  onOpenGlobalSearch?: () => void;
}

const SIDEBAR_COLLAPSED_KEY = 'luci_sidebar_collapsed';

function getDayBucket(isoDate: string): 'today' | 'yesterday' | 'older' {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return 'today';
  const d = new Date(ts);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 86_400_000;
  const itemDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (itemDay >= startToday) return 'today';
  if (itemDay >= startYesterday) return 'yesterday';
  return 'older';
}

function formatConversationStamp(isoDate: string): string {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return '';
  const d = new Date(ts);
  const bucket = getDayBucket(isoDate);
  if (bucket === 'today') {
    return d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' });
}

interface NavTooltipProps {
  label: string;
  show: boolean;
}

const CollapsedTooltip: React.FC<NavTooltipProps> = ({ label, show }) => {
  if (!show) return null;
  return (
    <span
      role="tooltip"
      className="pointer-events-none hidden lg:inline-flex items-center absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-[#141920]/95 border border-white/15 text-[11px] font-medium text-[#F2F5F8] whitespace-nowrap shadow-[0_8px_24px_rgba(0,0,0,0.5)] backdrop-blur-xl opacity-0 scale-95 group-hover/nav:opacity-100 group-hover/nav:scale-100 transition-all duration-150"
    >
      {label}
    </span>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  conversations,
  activeConversationId,
  activeTab,
  memoryCount,
  noteCount,
  smartHomeDeviceCount,
  isOwner,
  hasSurveillanceAccess,
  isOpen,
  onClose,
  onSelectTab,
  onNewConversation,
  onSelectConversation,
  onDeleteConversation,
  onRenameConversation,
  onTogglePin,
  user,
  authLoading,
  authError,
  onLogin,
  onLogout,
  onOpenPlanModal,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [historyOpen, setHistoryOpen] = useState(true);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, isCollapsed ? '1' : '0');
    } catch {}
  }, [isCollapsed]);

  const { pinned, todayList, yesterdayList, olderList, hasAnyMatch } = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = conversations.filter((c) =>
      (c.title || 'Conversa sem título').toLowerCase().includes(query)
    );
    const pinnedItems = filtered.filter((c) => c.pinned);
    const unpinnedItems = filtered.filter((c) => !c.pinned);

    const todayItems: Conversation[] = [];
    const yesterdayItems: Conversation[] = [];
    const olderItems: Conversation[] = [];

    for (const item of unpinnedItems) {
      const bucket = getDayBucket(item.updatedAt || item.createdAt);
      if (bucket === 'today') todayItems.push(item);
      else if (bucket === 'yesterday') yesterdayItems.push(item);
      else olderItems.push(item);
    }

    return {
      pinned: pinnedItems,
      todayList: todayItems,
      yesterdayList: yesterdayItems,
      olderList: olderItems,
      hasAnyMatch: filtered.length > 0,
    };
  }, [conversations, search]);

  const closeOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      onClose();
    }
  };

  const handleCollapsedSearchExpand = () => {
    setIsCollapsed(false);
    window.setTimeout(() => searchInputRef.current?.focus(), 220);
  };

  const startRename = (c: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(c.id);
    setEditTitle(c.title);
  };

  const saveRename = (id: string, e: React.FormEvent) => {
    e.preventDefault();
    if (editTitle.trim()) {
      onRenameConversation(id, editTitle.trim());
    }
    setEditingId(null);
  };

  const renderConversationGroup = (label: string, items: Conversation[]) => {
    if (items.length === 0) return null;
    return (
      <div className="space-y-0.5">
        <div className="flex items-center justify-between px-2 py-0.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#6d7785]">
            {label}
          </span>
          <span className="text-[10px] font-mono tabular-nums text-[#525c68]">{items.length}</span>
        </div>
        {items.map((c) => (
          <ConversationItem
            key={c.id}
            conversation={c}
            isActive={c.id === activeConversationId && activeTab === 'chat'}
            editingId={editingId}
            editTitle={editTitle}
            setEditTitle={setEditTitle}
            onSaveRename={saveRename}
            onStartRename={startRename}
            onSelect={() => {
              onSelectConversation(c.id);
              onSelectTab('chat');
              closeOnMobile();
            }}
            onTogglePin={(e) => {
              e.stopPropagation();
              onTogglePin(c.id);
            }}
            onDelete={(e) => {
              e.stopPropagation();
              onDeleteConversation(c.id);
            }}
          />
        ))}
      </div>
    );
  };

  const navButtonClass = (active: boolean) =>
    `group/nav relative w-full ${
      isCollapsed ? 'lg:w-11 lg:h-11 lg:mx-auto lg:px-0 lg:justify-center' : 'px-3 py-2 justify-between'
    } rounded-xl text-xs font-medium flex items-center transition-all duration-150 whitespace-nowrap ${
      active
        ? 'bg-white/[0.09] text-[#F4F7FA] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_16px_rgba(0,0,0,0.28)]'
        : 'text-[#97A2B0] border border-transparent hover:text-[#F4F7FA] hover:bg-white/[0.05] hover:border-white/[0.08]'
    }`;

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
          onClick={onClose}
        />
      )}

      <aside
        className={`fixed lg:relative top-0 bottom-0 left-0 z-40 lg:my-3 lg:ml-3 flex-shrink-0 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCollapsed ? 'w-[272px] lg:w-[68px]' : 'w-[272px]'
        } ${isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
      >
        {/* Desktop Floating Glass Collapse/Expand Toggle (exact Glassy SideBar V5 edge button) */}
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          aria-label={isCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'}
          title={isCollapsed ? 'Expandir' : 'Recolher'}
          className="hidden lg:flex items-center justify-center absolute -right-3.5 top-5 z-50 w-7 h-7 rounded-full bg-[#171c23]/95 border border-white/20 text-[#E8ECEF] hover:text-[#B4FF39] hover:border-[#B4FF39]/60 shadow-[0_6px_18px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-all duration-150"
        >
          {isCollapsed ? (
            <ChevronRight className="w-3.5 h-3.5" />
          ) : (
            <ChevronLeft className="w-3.5 h-3.5" />
          )}
        </button>

        {/* Glassy Sidebar Surface */}
        <div className="relative h-full w-full flex flex-col rounded-r-[26px] lg:rounded-[26px] bg-[linear-gradient(170deg,rgba(255,255,255,0.08)_0%,rgba(17,22,28,0.88)_36%,rgba(10,13,17,0.95)_100%)] border border-white/[0.12] backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.14)] overflow-visible">
          {/* Subtle top cyan/lime glass sheen */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-28 rounded-t-[26px] opacity-30"
            style={{
              background:
                'radial-gradient(ellipse 80% 70% at 30% 0%, rgba(0,229,255,0.24), rgba(180,255,57,0.12) 55%, transparent 80%)',
            }}
          />

          {/* Top Brand Header (Single 3D Orb + Luci wordmark) */}
          <div
            className={`relative z-10 flex items-center ${
              isCollapsed ? 'lg:justify-center lg:px-2 px-4' : 'justify-between px-4'
            } pt-4 pb-3 border-b border-white/[0.08]`}
          >
            <div className={`flex items-center ${isCollapsed ? 'lg:gap-0 gap-2.5' : 'gap-2.5'} min-w-0`}>
              <div className="relative flex-shrink-0 rounded-2xl bg-black/35 border border-white/10 p-0.5 shadow-[0_0_18px_rgba(90,245,184,0.15)]">
                <OrbCanvas state="idle" sizeVariant="mini" hideLabel />
              </div>

              <div className={`flex flex-col min-w-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                <span className="font-display italic font-semibold text-xl tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-1 leading-none">
                  Luci
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#97A2B0] hover:text-[#E8ECEF] hover:bg-white/10 transition-colors lg:hidden"
              aria-label="Fechar menu lateral"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </div>

          {/* Filter + New Chat Action */}
          <div className={`relative z-10 ${isCollapsed ? 'lg:px-2 px-3' : 'px-3'} pt-3 pb-2 space-y-2`}>
            {isCollapsed ? (
              <button
                type="button"
                onClick={handleCollapsedSearchExpand}
                className="group/nav relative hidden lg:flex w-11 h-11 mx-auto rounded-xl bg-white/[0.05] border border-white/[0.09] hover:border-white/25 text-[#97A2B0] hover:text-[#F4F7FA] items-center justify-center transition-colors"
                aria-label="Filtrar conversas"
              >
                <Search className="w-4 h-4" />
                <CollapsedTooltip label="Filtrar conversas" show />
              </button>
            ) : null}

            <div className={`relative ${isCollapsed ? 'lg:hidden' : ''}`}>
              <Search className="w-3.5 h-3.5 text-[#8A939E] absolute left-3 top-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar conversas"
                aria-label="Filtrar conversas no histórico"
                className="w-full bg-white/[0.05] border border-white/[0.09] rounded-xl pl-8 pr-3 py-1.5 text-xs text-[#E8ECEF] placeholder-[#8A939E] focus:outline-none focus:border-[#5AF5B8]/60 transition-colors"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onNewConversation();
                onSelectTab('chat');
                closeOnMobile();
              }}
              className={`group/nav relative w-full ${
                isCollapsed
                  ? 'lg:w-11 lg:h-11 lg:mx-auto lg:px-0 lg:justify-center px-3.5 py-2 justify-center'
                  : 'px-3.5 py-2 justify-center'
              } rounded-xl bg-[#B4FF39] hover:bg-[#c5ff5e] text-[#0D0F12] font-semibold text-xs flex items-center gap-2 shadow-[0_6px_22px_rgba(180,255,57,0.22)] transition-all duration-150 whitespace-nowrap`}
              aria-label="Novo Chat"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className={isCollapsed ? 'lg:hidden' : ''}>Novo Chat</span>
              <CollapsedTooltip label="Novo Chat" show={isCollapsed} />
            </button>
          </div>

          {/* Scrollable Navigation + Collapsible History Tree */}
          <div
            className={`relative z-10 flex-1 ${
              isCollapsed ? 'overflow-y-auto lg:overflow-visible lg:px-2 px-3' : 'overflow-y-auto px-3'
            } py-2 space-y-4`}
          >
            {/* Section: Principal */}
            <div>
              {!isCollapsed && (
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#7c8794] px-2 block mb-1.5">
                  Principal
                </span>
              )}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab('chat');
                    closeOnMobile();
                  }}
                  className={navButtonClass(activeTab === 'chat')}
                >
                  <span className="flex items-center gap-2.5">
                    <MessageSquare
                      className={`w-4 h-4 shrink-0 ${
                        activeTab === 'chat' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                      }`}
                    />
                    <span className={isCollapsed ? 'lg:hidden' : ''}>Conversa</span>
                  </span>
                  <CollapsedTooltip label="Conversa" show={isCollapsed} />
                </button>

                {user && (
                  <>
                    {hasSurveillanceAccess && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab('smarthome');
                          closeOnMobile();
                        }}
                        className={navButtonClass(activeTab === 'smarthome')}
                      >
                        <span className="flex items-center gap-2.5">
                          <Home
                            className={`w-4 h-4 shrink-0 ${
                              activeTab === 'smarthome' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                            }`}
                          />
                          <span className={isCollapsed ? 'lg:hidden' : ''}>
                            Casa Inteligente
                          </span>
                        </span>
                        {!isCollapsed && smartHomeDeviceCount > 0 && (
                          <span className="text-[11px] font-mono text-[#97A2B0] tabular-nums">
                            {smartHomeDeviceCount}
                          </span>
                        )}
                        <CollapsedTooltip label="Casa Inteligente" show={isCollapsed} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('memory');
                        closeOnMobile();
                      }}
                      className={navButtonClass(activeTab === 'memory')}
                    >
                      <span className="flex items-center gap-2.5">
                        <Brain
                          className={`w-4 h-4 shrink-0 ${
                            activeTab === 'memory' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                          }`}
                        />
                        <span className={isCollapsed ? 'lg:hidden' : ''}>Memória</span>
                      </span>
                      {!isCollapsed && memoryCount > 0 && (
                        <span className="text-[11px] font-mono text-[#97A2B0] tabular-nums">
                          {memoryCount}
                        </span>
                      )}
                      <CollapsedTooltip label="Memória" show={isCollapsed} />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('notes');
                        closeOnMobile();
                      }}
                      className={navButtonClass(activeTab === 'notes')}
                    >
                      <span className="flex items-center gap-2.5">
                        <CheckSquare
                          className={`w-4 h-4 shrink-0 ${
                            activeTab === 'notes' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                          }`}
                        />
                        <span className={isCollapsed ? 'lg:hidden' : ''}>Notas & Tarefas</span>
                      </span>
                      {!isCollapsed && noteCount > 0 && (
                        <span className="text-[11px] font-mono text-[#97A2B0] tabular-nums">
                          {noteCount}
                        </span>
                      )}
                      <CollapsedTooltip label="Notas & Tarefas" show={isCollapsed} />
                    </button>

                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTab('workspace');
                          closeOnMobile();
                        }}
                        className={navButtonClass(activeTab === 'workspace')}
                      >
                        <span className="flex items-center gap-2.5">
                          <Calendar
                            className={`w-4 h-4 shrink-0 ${
                              activeTab === 'workspace' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                            }`}
                          />
                          <span className={isCollapsed ? 'lg:hidden' : ''}>Google Workspace</span>
                        </span>
                        <CollapsedTooltip label="Google Workspace" show={isCollapsed} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectTab('settings');
                        closeOnMobile();
                      }}
                      className={navButtonClass(activeTab === 'settings')}
                    >
                      <span className="flex items-center gap-2.5">
                        <Settings
                          className={`w-4 h-4 shrink-0 ${
                            activeTab === 'settings' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                          }`}
                        />
                        <span className={isCollapsed ? 'lg:hidden' : ''}>Definições</span>
                      </span>
                      <CollapsedTooltip label="Definições" show={isCollapsed} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Section: Conversas Tree (Glassy SideBar V5 expandable tree) */}
            {!isCollapsed ? (
              <div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className="w-full px-2.5 py-1.5 rounded-xl text-xs font-medium text-[#D5DCE4] hover:text-white hover:bg-white/[0.04] flex items-center justify-between transition-colors"
                >
                  <span className="flex items-center gap-2">
                    <FolderOpen className="w-3.5 h-3.5 text-[#5AF5B8]" />
                    <span>Conversas</span>
                    <span className="text-[10px] font-mono text-[#7c8794] tabular-nums">
                      {conversations.length}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#7c8794] transition-transform duration-200 ${
                      historyOpen ? 'rotate-0' : '-rotate-90'
                    }`}
                  />
                </button>

                {historyOpen && (
                  <div className="relative mt-1.5 ml-3.5 pl-3 space-y-3">
                    {/* Hairline tree vertical branch */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-0 top-1 bottom-2 w-px bg-white/[0.1]"
                    />
                    {!hasAnyMatch ? (
                      <p className="text-xs font-mono text-[#7c8794] py-3">
                        Nenhuma conversa encontrada.
                      </p>
                    ) : (
                      <>
                        {renderConversationGroup('Fixadas', pinned)}
                        {renderConversationGroup('Hoje', todayList)}
                        {renderConversationGroup('Ontem', yesterdayList)}
                        {renderConversationGroup('Anteriores', olderList)}
                      </>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsCollapsed(false);
                  setHistoryOpen(true);
                }}
                className="group/nav relative hidden lg:flex w-11 h-11 mx-auto rounded-xl text-[#97A2B0] hover:text-[#F4F7FA] hover:bg-white/[0.06] items-center justify-center transition-colors"
                aria-label="Abrir histórico de conversas"
              >
                <FolderOpen className="w-4 h-4" />
                <CollapsedTooltip label={`Conversas (${conversations.length})`} show />
              </button>
            )}
          </div>

          {/* Bottom User Anchor */}
          <div
            className={`relative z-10 ${
              isCollapsed ? 'lg:p-2 p-3' : 'p-3'
            } border-t border-white/[0.08] space-y-2`}
          >
            {!isCollapsed && <PWAInstallButton variant="sidebar" />}

            {authLoading ? (
              <div
                className={`${
                  isCollapsed ? 'lg:h-10 lg:w-10 lg:mx-auto lg:px-0 justify-center' : 'px-3 py-2'
                } rounded-xl bg-white/[0.05] border border-white/[0.08] flex items-center`}
              >
                <span className="text-xs font-mono text-[#8A939E]">
                  {isCollapsed ? '...' : 'A verificar sessão...'}
                </span>
              </div>
            ) : user ? (
              <div className="space-y-1.5">
                <div
                  onClick={() => {
                    if (isCollapsed) setIsCollapsed(false);
                  }}
                  role={isCollapsed ? 'button' : undefined}
                  tabIndex={isCollapsed ? 0 : undefined}
                  onKeyDown={(e) => {
                    if (isCollapsed && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setIsCollapsed(false);
                    }
                  }}
                  className={`group/nav relative ${
                    isCollapsed
                      ? 'lg:p-1.5 lg:justify-center lg:cursor-pointer px-2.5 py-2 justify-between'
                      : 'px-2.5 py-2 justify-between'
                  } rounded-xl bg-white/[0.05] border border-white/[0.09] flex items-center gap-2`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-[#5AF5B8]/60 flex-shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#101c1a] border border-[#5AF5B8]/50 flex items-center justify-center text-[#B4FF39] flex-shrink-0">
                        <UserIcon className="w-4 h-4" />
                      </div>
                    )}
                    <div className={`min-w-0 ${isCollapsed ? 'lg:hidden' : ''}`}>
                      <p className="text-xs font-semibold text-[#F2F5F8] truncate">
                        {user.displayName || 'Utilizador'}
                      </p>
                      <p className="text-[10px] font-mono text-[#8A939E] truncate">{user.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onLogout}
                    className={`${
                      isCollapsed ? 'lg:hidden' : ''
                    } p-1.5 rounded-lg text-[#97A2B0] hover:text-[#ff7a6b] hover:bg-white/[0.08] transition-colors flex-shrink-0`}
                    title="Terminar sessão"
                    aria-label="Terminar sessão"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                  <CollapsedTooltip label={user.displayName || user.email} show={isCollapsed} />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className={`group/nav relative w-full ${
                  isCollapsed
                    ? 'lg:w-11 lg:h-11 lg:mx-auto lg:px-0 lg:justify-center px-3 py-2.5 justify-center'
                    : 'px-3 py-2.5 justify-center'
                } rounded-xl bg-white/[0.06] border border-white/[0.12] hover:border-[#B4FF39]/70 text-[#E8ECEF] hover:text-[#B4FF39] text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap`}
                aria-label="Iniciar Sessão"
              >
                <LogIn className="w-4 h-4 text-[#B4FF39] shrink-0" />
                <span className={isCollapsed ? 'lg:hidden' : ''}>Iniciar Sessão</span>
                <CollapsedTooltip label="Iniciar Sessão" show={isCollapsed} />
              </button>
            )}

            {authError && !isCollapsed && (
              <p className="text-[10px] font-mono text-[#ff7a6b] text-center px-1 leading-snug">
                {authError}
              </p>
            )}
          </div>
        </div>
      </aside>
    </>
  );
};

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  editingId: string | null;
  editTitle: string;
  setEditTitle: (val: string) => void;
  onSaveRename: (id: string, e: React.FormEvent) => void;
  onStartRename: (c: Conversation, e: React.MouseEvent) => void;
  onSelect: () => void;
  onTogglePin: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
}

const ConversationItem: React.FC<ConversationItemProps> = ({
  conversation,
  isActive,
  editingId,
  editTitle,
  setEditTitle,
  onSaveRename,
  onStartRename,
  onSelect,
  onTogglePin,
  onDelete,
}) => {
  const isEditing = editingId === conversation.id;
  const stamp = formatConversationStamp(conversation.updatedAt || conversation.createdAt);

  if (isEditing) {
    return (
      <form
        onSubmit={(e) => onSaveRename(conversation.id, e)}
        className="px-2.5 py-1.5 rounded-xl bg-white/[0.07] border border-[#B4FF39] flex items-center gap-1.5"
      >
        <input
          type="text"
          value={editTitle}
          onChange={(e) => setEditTitle(e.target.value)}
          className="w-full bg-transparent text-xs font-mono text-[#E8ECEF] focus:outline-none"
          autoFocus
        />
        <button type="submit" className="text-[#B4FF39] hover:opacity-80" aria-label="Guardar nome">
          <Check className="w-3.5 h-3.5" />
        </button>
      </form>
    );
  }

  return (
    <div
      onClick={onSelect}
      className={`group px-2.5 py-1.5 rounded-xl flex items-center justify-between cursor-pointer transition-colors duration-150 ${
        isActive
          ? 'bg-white/[0.09] text-[#F4F7FA] border border-white/[0.14]'
          : 'text-[#97A2B0] border border-transparent hover:text-[#F4F7FA] hover:bg-white/[0.05]'
      }`}
    >
      <div className="min-w-0 flex-1 pr-2">
        <p className="truncate text-xs font-medium leading-snug">
          {conversation.title || 'Conversa sem título'}
        </p>
        {stamp && (
          <p className="text-[10px] font-mono text-[#687382] tabular-nums mt-0.5">{stamp}</p>
        )}
      </div>

      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
        <button
          type="button"
          onClick={onTogglePin}
          className={`p-1 rounded hover:text-[#B4FF39] ${
            conversation.pinned ? 'text-[#B4FF39] opacity-100' : 'text-[#8A939E]'
          }`}
          title={conversation.pinned ? 'Desafixar' : 'Fixar no topo'}
        >
          <Pin className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={(e) => onStartRename(conversation, e)}
          className="p-1 rounded text-[#8A939E] hover:text-[#E8ECEF]"
          title="Renomear"
        >
          <Edit2 className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="p-1 rounded text-[#8A939E] hover:text-[#ff7a6b]"
          title="Apagar conversa"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
