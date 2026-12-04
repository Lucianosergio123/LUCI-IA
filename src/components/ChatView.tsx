import { API_BASE } from '../config';
import React, { useRef, useEffect, useState } from 'react';
import { Message, LuciState, AppSettings, ArtifactItem, FileAttachment, NoteItem, SmartDevice, WorkspaceCalendarEvent } from '../types';
import { OrbCanvas } from './OrbCanvas';
import { MarkdownText } from './MarkdownText';
import { getCurrentIdToken } from '../firebase';
import { buildDailyBriefing } from '../utils/briefingUtils';
import { sanitizeSafeImageSrc, sanitizeSafeUrl } from '../utils/sanitize';
import {
  exportMarkdownDocument,
  exportWordDocument,
  exportCsvFromMarkdown,
  hasMarkdownTable,
} from '../utils/exportUtils';
import {
  Menu,
  Mic,
  Send,
  Code2,
  Copy,
  Check,
  Paperclip,
  Image as ImageIcon,
  Wand2,
  X,
  FileText,
  Download,
  Volume2,
  Maximize2,
  Trash2,
  Globe,
  ExternalLink,
  Headphones,
  CheckSquare,
  Square,
  ShieldAlert,
  ShieldCheck,
  ArrowRight,
  Clock,
  Brain,
  Table2,
  Camera,
  Timer,
  Calendar,
} from 'lucide-react';
import { CameraCaptureModal } from './CameraCaptureModal';
import { formatFocusSeconds } from './FocusTimerBar';

interface ChatViewProps {
  messages: Message[];
  luciState: LuciState;
  audioLevel: number;
  speechBump: number;
  input: string;
  isBusy: boolean;
  isListening: boolean;
  isOwner: boolean;
  isAuthenticated?: boolean;
  hasSurveillanceAccess?: boolean;
  onOpenPlanModal?: () => void;
  settings: AppSettings;
  notes?: NoteItem[];
  smartDevices?: SmartDevice[];
  onInputChange: (val: string) => void;
  onSendMessage: (text?: string, viaVoice?: boolean, attachments?: FileAttachment[]) => void;
  onGenerateImage?: (prompt: string, style?: string) => void;
  onToggleMic: () => void;
  onClearChat: () => void;
  onOpenSidebar: () => void;
  onUpdateSettings: (newSettings: Partial<AppSettings>) => void;
  onSelectArtifact: (artifact: ArtifactItem) => void;
  onSpeakText?: (text: string) => void;
  onToggleCompleteNote?: (id: string) => void;
  onNavigateTab?: (tab: 'chat' | 'smarthome' | 'memory' | 'notes' | 'workspace' | 'settings') => void;
  onResolvePendingAction?: (messageId: string, actionId: string, decision: 'confirm' | 'cancel') => void;
  onOpenGlobalSearch?: () => void;
  focusBarOpen?: boolean;
  focusRunning?: boolean;
  focusSecondsLeft?: number;
  onToggleFocusBar?: () => void;
  workspaceConnected?: boolean;
  workspaceEvents?: WorkspaceCalendarEvent[];
  onConnectWorkspace?: () => Promise<void>;
  statusMessage?: string;
}

interface SlashCommandItem {
  cmd: string;
  label: string;
  desc: string;
  mode: 'send' | 'fill';
  payload: string;
  access?: 'auth' | 'surveillance' | 'owner';
}

const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    cmd: '/briefing',
    label: 'Briefing do Dia',
    desc: 'Prioridades, prazos e estado da conta',
    mode: 'send',
    payload: 'Faz o meu briefing completo de hoje com prioridades e prazos.',
    access: 'auth',
  },
  {
    cmd: '/fecho',
    label: 'Fecho do Dia',
    desc: 'Resumo de concluídas hoje e reagendar atrasos',
    mode: 'send',
    payload: 'Faz o resumo de fim do dia: o que foi concluído hoje, o que ficou pendente e sugere novos horários para tarefas atrasadas.',
    access: 'auth',
  },
  {
    cmd: '/tarefa',
    label: 'Nova Tarefa com Prazo',
    desc: 'Regista tarefa/lembrete com data e hora',
    mode: 'fill',
    payload: 'Cria uma tarefa com prazo para: ',
    access: 'auth',
  },
  {
    cmd: '/sair',
    label: 'Rotina: Vou Sair',
    desc: 'Trancar portas, apagar luzes, armar alarme',
    mode: 'send',
    payload: 'Executa a rotina sair de casa agora.',
    access: 'surveillance',
  },
  {
    cmd: '/noite',
    label: 'Rotina: Boa Noite',
    desc: 'Modo noturno seguro na residência',
    mode: 'send',
    payload: 'Executa a rotina boa noite agora.',
    access: 'surveillance',
  },
  {
    cmd: '/agenda',
    label: 'Agenda Google',
    desc: 'Próximos eventos da Agenda Google',
    mode: 'send',
    payload: 'Mostra os meus próximos eventos na Agenda Google hoje e esta semana.',
    access: 'owner',
  },
  {
    cmd: '/email',
    label: 'Resumo do Gmail',
    desc: 'Lista e resume os e-mails mais recentes',
    mode: 'send',
    payload: 'Lista e resume os meus e-mails mais recentes no Gmail.',
    access: 'owner',
  },
  {
    cmd: '/resumir',
    label: 'Resumir Conteúdo',
    desc: 'Sintetiza texto em pontos-chave e ações',
    mode: 'fill',
    payload: 'Resume em pontos-chave objetivos e ações práticas:\n',
  },
  {
    cmd: '/traduzir',
    label: 'Traduzir com Rigor',
    desc: 'Tradução técnica e natural',
    mode: 'fill',
    payload: 'Traduz para português natural mantendo rigor técnico:\n',
  },
  {
    cmd: '/plano',
    label: 'Plano em Tabela',
    desc: 'Estrutura um plano passo a passo exportável',
    mode: 'fill',
    payload: 'Cria um plano estruturado passo a passo (em tabela com prazos e prioridades) para: ',
  },
];

const AUTH_QUICK_ACTIONS = [
  'Briefing do dia e prioridades',
  'Quais são as minhas tarefas de hoje?',
];

const SURVEILLANCE_QUICK_ACTION = 'Verifica a câmara da entrada';

const STYLES = [
  { id: 'photorealistic', label: 'Fotorrealista 8K', desc: 'Retrato/cena ultra-realista 8k, iluminação de estúdio' },
  { id: 'cinematic', label: 'Cinemático 35mm', desc: 'Filme analógico Kodak, profundidade de campo' },
  { id: 'portrait', label: 'Retrato de Estúdio', desc: 'Fotografia de pessoas, lentes 85mm f/1.4' },
  { id: 'cyberpunk', label: 'Cyberpunk Realista', desc: 'Cenários futuristas, luzes de néon fotorrealistas' },
  { id: 'architecture', label: 'Arquitetura', desc: 'Design contemporâneo, luz solar natural' },
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 19) return 'Boa tarde';
  return 'Boa noite';
}

export const ChatView: React.FC<ChatViewProps> = ({
  messages,
  luciState,
  audioLevel,
  speechBump,
  input,
  isBusy,
  isListening,
  isOwner,
  isAuthenticated = false,
  hasSurveillanceAccess = false,
  onOpenPlanModal,
  settings,
  notes = [],
  smartDevices = [],
  onInputChange,
  onSendMessage,
  onGenerateImage,
  onToggleMic,
  onClearChat,
  onOpenSidebar,
  onUpdateSettings,
  onSelectArtifact,
  onSpeakText,
  onToggleCompleteNote,
  onNavigateTab,
  onResolvePendingAction,
  onOpenGlobalSearch,
  focusBarOpen = false,
  focusRunning = false,
  focusSecondsLeft = 0,
  onToggleFocusBar,
  workspaceConnected = false,
  workspaceEvents = [],
  onConnectWorkspace,
  statusMessage,
}) => {
  const logRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pendingAttachments, setPendingAttachments] = useState<FileAttachment[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [showImagePromptModal, setShowImagePromptModal] = useState(false);
  const [imagePromptInput, setImagePromptInput] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<
    'photorealistic' | 'cinematic' | 'portrait' | 'cyberpunk' | 'architecture'
  >('photorealistic');
  const [isEnhancing, setIsEnhancing] = useState(false);

  const canAccessAccount = isOwner || isAuthenticated;
  const canAccessSurveillance = isOwner || hasSurveillanceAccess;
  const availableSlashCommands = SLASH_COMMANDS.filter((c) => {
    if (!c.access) return true;
    if (c.access === 'auth') return canAccessAccount;
    if (c.access === 'surveillance') return canAccessSurveillance;
    if (c.access === 'owner') return isOwner;
    return true;
  });
  const isSlashActive = input.startsWith('/') && !input.includes('\n') && input.length <= 24;
  const slashQuery = isSlashActive ? input.slice(1).toLowerCase() : '';
  const filteredSlashCommands = isSlashActive
    ? availableSlashCommands.filter(
        (c) =>
          c.cmd.slice(1).includes(slashQuery) ||
          c.label.toLowerCase().includes(slashQuery)
      )
    : [];

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery, isSlashActive]);

  useEffect(() => {
    if (logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [messages, luciState, pendingAttachments]);

  const handleInput = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    onInputChange(e.target.value);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  };

  const applySlashCommand = (item: SlashCommandItem) => {
    if (item.mode === 'send') {
      onInputChange('');
      onSendMessage(item.payload, false, pendingAttachments);
      setPendingAttachments([]);
    } else {
      onInputChange(item.payload);
      setTimeout(() => textareaRef.current?.focus(), 20);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSlashActive && filteredSlashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + filteredSlashCommands.length) % filteredSlashCommands.length);
        return;
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.shiftKey)) {
        e.preventDefault();
        const picked = filteredSlashCommands[slashIndex] || filteredSlashCommands[0];
        if (picked) applySlashCommand(picked);
        return;
      }
      if (e.key === 'Escape') {
        onInputChange('');
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleQuickAnalyzeAttachment = (instruction: string) => {
    if (isBusy || pendingAttachments.length === 0) return;
    onSendMessage(instruction, false, pendingAttachments);
    setPendingAttachments([]);
    onInputChange('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleSend = () => {
    if (isBusy) return;
    const trimmed = input.trim();
    if (!trimmed && pendingAttachments.length === 0) return;

    const imgGenRegex =
      /^(?:gera(?:r)?|cria(?:r)?|desenha(?:r)?)\s+(?:uma\s+)?imagem\s+(?:de\s+|do\s+|da\s+)?(.+)$/i;
    const match = trimmed.match(imgGenRegex);

    if (match && onGenerateImage) {
      onGenerateImage(match[1]);
      onInputChange('');
      setPendingAttachments([]);
      return;
    }

    onSendMessage(trimmed || 'Analisa este ficheiro anexado:', false, pendingAttachments);
    setPendingAttachments([]);
    onInputChange('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleCopyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const processFiles = (files: FileList | File[]) => {
    const fileArray = Array.from(files);
    fileArray.forEach((file) => {
      const isImg = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type);
      const reader = new FileReader();

      reader.onload = () => {
        const result = reader.result as string;
        const safeImg = isImg ? sanitizeSafeImageSrc(result) : '';
        const newAttachment: FileAttachment = {
          id: 'att_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6),
          name: file.name,
          size: file.size,
          type: file.type || 'application/octet-stream',
          dataUrl: safeImg || undefined,
          textContent: !isImg ? (typeof result === 'string' ? result.slice(0, 150000) : '') : undefined,
        };

        setPendingAttachments((prev) => [...prev, newAttachment]);
      };

      if (isImg) {
        reader.readAsDataURL(file);
      } else {
        reader.readAsText(file);
      }
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setPendingAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const handleEnhancePrompt = async () => {
    if (!imagePromptInput.trim() || isEnhancing) return;
    setIsEnhancing(true);
    try {
      const token = await getCurrentIdToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(API_BASE + '/api/enhance-prompt', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ prompt: imagePromptInput.trim(), style: selectedStyle }),
      });
      const data = await res.json();
      if (data.enhancedPrompt) {
        setImagePromptInput(data.enhancedPrompt);
      }
    } catch {
    } finally {
      setIsEnhancing(false);
    }
  };

  const handleTriggerImagePrompt = () => {
    if (imagePromptInput.trim() && onGenerateImage) {
      onGenerateImage(imagePromptInput.trim(), selectedStyle);
      setImagePromptInput('');
      setShowImagePromptModal(false);
    }
  };

  const hasStarted = messages.length > 0;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
      className="flex-1 flex flex-col h-full bg-[#0D0F12] relative overflow-hidden"
    >
      {/* Drag & Drop Visual Overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-50 bg-[#0D0F12]/90 backdrop-blur-md border-2 border-dashed border-[#B4FF39] flex flex-col items-center justify-center pointer-events-none">
          <div className="w-16 h-16 rounded-2xl bg-[#B4FF39]/10 border border-[#B4FF39] flex items-center justify-center mb-3">
            <Paperclip className="w-8 h-8 text-[#B4FF39]" />
          </div>
          <p className="text-lg font-bold text-[#E8ECEF]">Larga os teus ficheiros aqui</p>
          <p className="text-xs font-mono text-[#8A939E] mt-1">Imagens, documentos ou código</p>
        </div>
      )}

      {/* Header */}
      <header className="flex items-center justify-between px-4 sm:px-6 py-3 border-b border-[#20252e] max-w-4xl w-full mx-auto bg-[#0D0F12]/95 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenSidebar}
            className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26] lg:hidden transition-colors"
            title="Menu de navegação"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5">
            <span className="font-display italic font-semibold text-xl tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-1">
              Luci
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {canAccessAccount && onToggleFocusBar && (
            <button
              type="button"
              onClick={onToggleFocusBar}
              className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-mono flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                focusBarOpen || focusRunning
                  ? 'bg-[#5cc8ff]/15 text-[#5cc8ff] border border-[#5cc8ff]/40'
                  : 'text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]'
              }`}
              title="Sessão de Foco (Pomodoro)"
              aria-label="Alternar temporizador de foco"
            >
              <Timer className="w-4 h-4" />
              <span className="hidden sm:inline">
                {focusRunning || focusBarOpen ? formatFocusSeconds(focusSecondsLeft) : 'Foco'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onUpdateSettings({ handsFree: !settings.handsFree })}
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              settings.handsFree
                ? 'bg-[#B4FF39]/15 text-[#B4FF39] border border-[#B4FF39]/40'
                : 'text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b1f26]'
            }`}
            title={
              settings.handsFree
                ? 'Conversa contínua ativa (clica para desativar)'
                : 'Ativar conversa contínua por voz'
            }
            aria-label="Alternar conversa contínua por voz"
          >
            <Headphones className="w-4 h-4" />
            <span className="hidden sm:inline">Mãos-Livres</span>
          </button>
          {hasStarted && (
            <button
              onClick={onClearChat}
              className="p-2 rounded-lg text-[#8A939E] hover:text-red-400 hover:bg-[#1b1f26] transition-colors"
              title="Limpar conversa"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* 3D Orb Stage */}
      <div className="w-full max-w-4xl mx-auto px-4 pt-1 pb-1">
        <OrbCanvas
          state={luciState}
          audioLevel={audioLevel}
          speechBump={speechBump}
          hasStarted={hasStarted}
          mode={settings.orbMode}
        />
      </div>

      {/* Message Log */}
      <main
        ref={logRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-3 scroll-smooth max-w-4xl w-full mx-auto"
      >
        {!hasStarted ? (
          <div className="min-h-full py-6 sm:py-8 flex flex-col items-center justify-center text-center max-w-xl mx-auto px-2">
            <p className="text-[13px] sm:text-sm text-[#9AA4B0] font-normal tracking-wide mb-2.5">
              {(() => {
                const greeting = getTimeGreeting();
                const firstName = canAccessAccount ? settings.userName.trim().split(/\s+/)[0] : '';
                return firstName ? `${greeting}, ${firstName}` : greeting;
              })()}
            </p>

            <h1 className="font-display font-medium text-[clamp(2rem,4.5vw,3.1rem)] tracking-[-0.015em] text-[#F2F5F8] leading-[1.14] text-balance">
              Olá, sou a{' '}
              <em className="italic font-semibold text-transparent bg-clip-text bg-gradient-to-r from-[#00E5FF] via-[#5AF5B8] to-[#B4FF39] pr-1">
                Luci
              </em>
              .
            </h1>

            <p className="mt-3.5 text-[15px] sm:text-base text-[#9AA4B0] font-normal leading-relaxed max-w-md text-balance">
              Em que posso ser útil hoje?
            </p>

            {/* Quick actions & proactive Radar do Dia for authenticated accounts */}
            {canAccessAccount && (
              <>
                <div className="flex flex-wrap gap-2.5 justify-center w-full mt-6">
                  {[
                    ...AUTH_QUICK_ACTIONS,
                    ...(canAccessSurveillance ? [SURVEILLANCE_QUICK_ACTION] : []),
                  ].map((chipText, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onSendMessage(chipText, false)}
                      className="min-h-[40px] bg-[#14171c] border border-[#262b33] hover:border-[#B4FF39]/70 rounded-xl px-3.5 py-2 text-[12.5px] font-medium text-left text-[#E8ECEF] transition-colors hover:bg-[#1b1f26]"
                    >
                      {chipText}
                    </button>
                  ))}
                </div>

                {(() => {
                  const briefing = buildDailyBriefing(notes, smartDevices, settings.userName);
                  return (
                    <div className="w-full max-w-2xl mt-6 bg-[#111419]/90 border border-[#242a34] rounded-2xl p-4 text-left shadow-xl">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#1f2530]">
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <span className="uppercase tracking-wider text-[#E8ECEF] font-semibold">
                            Radar do Dia
                          </span>
                          {briefing.overdueNotes.length > 0 && (
                            <span className="text-[#ff7a6b]">
                              · {briefing.overdueNotes.length} atrasada(s)
                            </span>
                          )}
                          {briefing.todayNotes.length > 0 && (
                            <span className="text-[#38bdf8]">
                              · {briefing.todayNotes.length} hoje
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {onSpeakText && (
                            <button
                              type="button"
                              onClick={() => onSpeakText(briefing.spokenScript)}
                              className="px-2.5 py-1 rounded-lg bg-[#181d25] border border-[#2a313d] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors flex items-center gap-1.5"
                              title="Ouvir resumo em voz alta"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              Ouvir Briefing
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onSendMessage(
                                canAccessSurveillance
                                  ? 'Faz o meu briefing completo de hoje com prioridades, prazos e estado da casa.'
                                  : 'Faz o meu briefing completo de hoje com prioridades e prazos.',
                                false
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#B4FF39]/12 border border-[#B4FF39]/35 hover:bg-[#B4FF39]/20 text-[11px] font-mono text-[#B4FF39] transition-colors"
                          >
                            Plano do Dia
                          </button>
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          canAccessSurveillance ? 'sm:grid-cols-2' : ''
                        } gap-3.5`}
                      >
                        {/* Tasks Column */}
                        <div className="bg-[#0D0F12]/70 border border-[#1f242d] rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider flex items-center gap-1.5">
                              <CheckSquare className="w-3.5 h-3.5 text-[#B4FF39]" />
                              Foco ({briefing.pendingCount})
                            </span>
                            {onNavigateTab && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab('notes')}
                                className="text-[11px] font-mono text-[#8A939E] hover:text-[#B4FF39] flex items-center gap-1 transition-colors"
                              >
                                Abrir <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>

                          {briefing.topFocusNotes.length === 0 ? (
                            <p className="text-xs text-[#8A939E] py-1">
                              Sem tarefas pendentes neste momento.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {briefing.topFocusNotes.slice(0, 2).map((n) => {
                                const isOverdue = Boolean(
                                  n.dueAt && Date.parse(n.dueAt) < Date.now()
                                );
                                return (
                                  <div
                                    key={n.id}
                                    className="flex items-start gap-2 text-xs text-[#E8ECEF]"
                                  >
                                    {onToggleCompleteNote && (
                                      <button
                                        type="button"
                                        onClick={() => onToggleCompleteNote(n.id)}
                                        className="mt-0.5 text-[#8A939E] hover:text-[#B4FF39] flex-shrink-0"
                                        title="Concluir tarefa"
                                      >
                                        <Square className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-medium">{n.title}</p>
                                      {n.dueAt && (
                                        <p
                                          className={`text-[10px] font-mono flex items-center gap-1 ${
                                            isOverdue ? 'text-[#ff7a6b]' : 'text-[#38bdf8]'
                                          }`}
                                        >
                                          <Clock className="w-2.5 h-2.5" />
                                          {isOverdue ? 'Atrasada · ' : ''}
                                          {new Date(n.dueAt).toLocaleString('pt-PT', {
                                            day: '2-digit',
                                            month: '2-digit',
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* Smart Home / Surveillance Column */}
                        {canAccessSurveillance && (
                          <div className="bg-[#0D0F12]/70 border border-[#1f242d] rounded-xl p-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-mono text-[#8A939E] uppercase tracking-wider flex items-center gap-1.5">
                                {briefing.homeAlerts.length > 0 ? (
                                  <ShieldAlert className="w-3.5 h-3.5 text-[#ff7a6b]" />
                                ) : (
                                  <ShieldCheck className="w-3.5 h-3.5 text-[#B4FF39]" />
                                )}
                                Vigilância & Casa
                              </span>
                              {onNavigateTab && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab('smarthome')}
                                  className="text-[11px] font-mono text-[#8A939E] hover:text-[#B4FF39] flex items-center gap-1 transition-colors"
                                >
                                  Abrir <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>

                            {briefing.homeAlerts.length === 0 ? (
                              <p className="text-xs text-[#9AA4B0] py-1">
                                {smartDevices.length > 0
                                  ? `${smartDevices.length} dispositivo(s) monitorizado(s) — tudo seguro e sem alertas.`
                                  : 'Nenhum dispositivo registado ainda.'}
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {briefing.homeAlerts.slice(0, 2).map((al) => (
                                  <div
                                    key={al.id}
                                    className={`text-xs px-2 py-1 rounded-lg border ${
                                      al.severity === 'high'
                                        ? 'bg-[#ff7a6b]/10 border-[#ff7a6b]/30 text-[#ff9f94]'
                                        : 'bg-[#f59e0b]/10 border-[#f59e0b]/30 text-[#fbbf24]'
                                    }`}
                                  >
                                    {al.message}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Google Workspace compact status strip (Owner only) */}
                      {isOwner && (
                        <div className="mt-3 pt-3 border-t border-[#1f2530] flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <Calendar className="w-3.5 h-3.5 text-[#38bdf8] flex-shrink-0" />
                            {workspaceConnected ? (
                              workspaceEvents.length > 0 ? (
                                <span className="text-[#E8ECEF] truncate">
                                  <span className="text-[#8A939E] font-mono mr-1.5">Próximo evento:</span>
                                  <span className="font-medium">{workspaceEvents[0].summary}</span>
                                  {workspaceEvents[0].start && (
                                    <span className="text-[#38bdf8] font-mono ml-1.5">
                                      ({new Date(workspaceEvents[0].start).toLocaleString('pt-PT', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                      })})
                                    </span>
                                  )}
                                </span>
                              ) : (
                                <span className="text-[#9AA4B0]">
                                  Google Workspace ligado · Sem eventos próximos
                                </span>
                              )
                            ) : (
                              <span className="text-[#8A939E]">
                                Agenda & Gmail desligados nesta sessão
                              </span>
                            )}
                          </div>

                          {workspaceConnected ? (
                            onNavigateTab && (
                              <button
                                type="button"
                                onClick={() => onNavigateTab('workspace')}
                                className="text-[11px] font-mono text-[#38bdf8] hover:text-[#B4FF39] flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
                              >
                                Abrir Workspace <ArrowRight className="w-3 h-3" />
                              </button>
                            )
                          ) : (
                            onConnectWorkspace && (
                              <button
                                type="button"
                                onClick={() => {
                                  void onConnectWorkspace();
                                }}
                                className="px-2.5 py-1 rounded-lg bg-[#181d25] border border-[#2a313d] hover:border-[#38bdf8]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#38bdf8] transition-colors whitespace-nowrap shrink-0"
                              >
                                Ligar Google
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-5 pb-6">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';

              return (
                <div key={msg.id} className="animate-rise">
                  {isUser ? (
                    <div className="flex justify-end">
                      <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm p-4 bg-[#161a23] border border-[#2d3648] text-[#E8ECEF] group relative">
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2 mb-3">
                            {msg.attachments.map((att) => {
                              const safeAttSrc = sanitizeSafeImageSrc(att.dataUrl);
                              return (
                              <div
                                key={att.id}
                                className="flex items-center gap-2 p-1.5 pr-3 rounded-lg bg-[#0e1117] border border-[#2a3243]"
                              >
                                {safeAttSrc ? (
                                  <img
                                    src={safeAttSrc}
                                    alt={att.name || 'Anexo'}
                                    referrerPolicy="no-referrer"
                                    onClick={() => setPreviewImage(safeAttSrc)}
                                    className="w-10 h-10 object-cover rounded cursor-pointer hover:opacity-80 transition"
                                  />
                                ) : (
                                  <div className="w-8 h-8 rounded bg-[#1f2633] flex items-center justify-center text-[#B4FF39]">
                                    <FileText className="w-4 h-4" />
                                  </div>
                                )}
                                <div className="text-left">
                                  <p className="text-xs font-semibold truncate max-w-[140px] text-[#E8ECEF]">
                                    {att.name || 'ficheiro'}
                                  </p>
                                  <p className="text-[10px] font-mono text-[#8A939E] tabular-nums">
                                    {((att.size || 0) / 1024).toFixed(1)} KB
                                  </p>
                                </div>
                              </div>
                            );
                            })}
                          </div>
                        )}

                        <p className="text-[15px] leading-[1.68] whitespace-pre-wrap text-[#F2F5F8] font-normal">
                          {msg.content}
                        </p>

                        <div className="flex items-center justify-end gap-2 mt-2 pt-1 border-t border-[#222a38] text-[10px] font-mono text-[#8A939E] tabular-nums">
                          <span>{msg.timestamp}</span>
                          <button
                            onClick={() => handleCopyText(msg.id, msg.content)}
                            className="opacity-0 group-hover:opacity-100 hover:text-[#E8ECEF] transition-opacity"
                            title="Copiar texto"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3 h-3 text-[#B4FF39]" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-start">
                      <div className="flex-1 min-w-0 max-w-[92%] sm:max-w-[85%] rounded-2xl rounded-tl-sm p-4 sm:p-5 bg-[#12151d] border border-[#212836] group">
                        <div className="flex items-center justify-between pb-2 mb-2.5 border-b border-[#1e2533]">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-[#B4FF39] tracking-wider uppercase">
                              Luci
                            </span>
                            <span className="text-[10px] font-mono text-[#8A939E]">·</span>
                            <span className="text-[10px] font-mono text-[#8A939E] tabular-nums">
                              {msg.timestamp}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {onSpeakText && (
                              <button
                                onClick={() => onSpeakText(msg.content)}
                                className="p-1 rounded text-[#8A939E] hover:text-[#B4FF39] transition-colors"
                                title="Ouvir em voz alta"
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {msg.content.trim().length > 40 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => exportMarkdownDocument(msg.content, 'resposta-luci')}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b202b] transition-colors whitespace-nowrap"
                                  title="Exportar em Markdown (.md)"
                                >
                                  .md
                                </button>
                                <button
                                  type="button"
                                  onClick={() => exportWordDocument(msg.content, 'documento-luci')}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b202b] transition-colors whitespace-nowrap"
                                  title="Exportar para Word (.doc)"
                                >
                                  Word
                                </button>
                                {hasMarkdownTable(msg.content) && (
                                  <button
                                    type="button"
                                    onClick={() => exportCsvFromMarkdown(msg.content, 'tabela-luci')}
                                    className="px-1.5 py-0.5 rounded text-[10px] font-mono text-[#B4FF39] hover:bg-[#B4FF39]/15 transition-colors flex items-center gap-1 whitespace-nowrap"
                                    title="Exportar tabela para Excel/CSV"
                                  >
                                    <Table2 className="w-3 h-3" />
                                    CSV
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              onClick={() => handleCopyText(msg.id, msg.content)}
                              className="p-1 rounded text-[#8A939E] hover:text-[#E8ECEF] transition-colors"
                              title="Copiar resposta"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3.5 h-3.5 text-[#B4FF39]" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div className="text-[15px] leading-[1.7] text-[#ECEFF4] font-normal">
                          <MarkdownText content={msg.content} />
                        </div>

                        {/* 1-Tap Confirmation Cards for Sensitive Actions */}
                        {canAccessAccount && msg.pendingActions && msg.pendingActions.length > 0 && (
                          <div className="mt-4 space-y-2.5">
                            {msg.pendingActions.map((pa) => (
                              <div
                                key={pa.id}
                                className={`rounded-xl border p-3.5 transition-colors ${
                                  pa.status === 'pending'
                                    ? 'bg-[#171b24] border-[#f59e0b]/45'
                                    : pa.status === 'confirmed'
                                    ? 'bg-[#121915] border-[#B4FF39]/35'
                                    : 'bg-[#14171d] border-[#262d3a]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    {pa.status === 'confirmed' ? (
                                      <ShieldCheck className="w-4 h-4 text-[#B4FF39] mt-0.5 flex-shrink-0" />
                                    ) : (
                                      <ShieldAlert
                                        className={`w-4 h-4 mt-0.5 flex-shrink-0 ${
                                          pa.status === 'cancelled' ? 'text-[#8A939E]' : 'text-[#fbbf24]'
                                        }`}
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-[#E8ECEF]">
                                        {pa.title}
                                      </p>
                                      <p className="text-xs text-[#9AA4B0] mt-0.5 leading-relaxed">
                                        {pa.description}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                {pa.status === 'pending' ? (
                                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-[#242b38]">
                                    <button
                                      type="button"
                                      onClick={() => onResolvePendingAction?.(msg.id, pa.id, 'confirm')}
                                      className="px-3.5 py-1.5 rounded-lg bg-[#B4FF39] text-[#0D0F12] text-xs font-semibold hover:bg-[#c5ff5e] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      Confirmar e Executar
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onResolvePendingAction?.(msg.id, pa.id, 'cancel')}
                                      className="px-3 py-1.5 rounded-lg border border-[#2d3646] text-xs text-[#9AA4B0] hover:text-[#E8ECEF] hover:bg-[#1c222e] transition-colors whitespace-nowrap shrink-0"
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                ) : (
                                  <p
                                    className={`text-[11px] font-mono mt-2.5 pt-2 border-t border-[#1e2533] ${
                                      pa.status === 'confirmed' ? 'text-[#B4FF39]' : 'text-[#8A939E]'
                                    }`}
                                  >
                                    {pa.status === 'confirmed'
                                      ? 'Ação confirmada e executada pela conta.'
                                      : 'Ação cancelada pela conta.'}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Memory update summary */}
                        {canAccessAccount &&
                          msg.traces &&
                          msg.traces.some((tr) => tr.skill === 'guardar_memoria' && !tr.err && tr.data?.memoria) && (
                            <div className="mt-3 pt-2.5 border-t border-[#1e2533] flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 text-[#5AF5B8] min-w-0">
                                <Brain className="w-3.5 h-3.5 flex-shrink-0" />
                                <span className="truncate">
                                  Guardado na memória:{' '}
                                  {msg.traces
                                    .filter((tr) => tr.skill === 'guardar_memoria' && !tr.err && tr.data?.memoria)
                                    .map((tr) => String(tr.data.memoria.key || '').replace(/_/g, ' '))
                                    .join(', ')}
                                </span>
                              </div>
                              {onNavigateTab && (
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab('memory')}
                                  className="text-[11px] font-mono text-[#8A939E] hover:text-[#B4FF39] transition-colors whitespace-nowrap shrink-0"
                                >
                                  Ver Memórias →
                                </button>
                              )}
                            </div>
                          )}

                        {/* Web Grounding Sources */}
                        {msg.sources && msg.sources.some((s) => Boolean(sanitizeSafeUrl(s.uri))) && (
                          <div className="mt-4 pt-3 border-t border-[#1e2533] space-y-2">
                            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#5cc8ff] uppercase tracking-wider">
                              <Globe className="w-3 h-3" />
                              <span>Fontes da Web</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                              {msg.sources.map((src, idx) => {
                                const safeSrcUri = sanitizeSafeUrl(src.uri);
                                if (!safeSrcUri) return null;
                                return (
                                  <a
                                    key={`${msg.id}_src_${idx}`}
                                    href={safeSrcUri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0e1117] border border-[#222b3a] hover:border-[#5cc8ff]/60 text-xs text-[#E8ECEF] hover:text-[#5cc8ff] transition-colors group/src"
                                  >
                                    <span className="truncate font-mono text-[11px]">{src.title}</span>
                                    <ExternalLink className="w-3 h-3 text-[#8A939E] group-hover/src:text-[#5cc8ff] flex-shrink-0" />
                                  </a>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {(() => {
                          const safeGenImg = sanitizeSafeImageSrc(msg.generatedImage);
                          if (!safeGenImg) return null;
                          return (
                            <div className="mt-4 rounded-xl overflow-hidden border border-[#B4FF39]/40 bg-[#0d0f14] relative group/img">
                              <img
                                src={safeGenImg}
                                alt="Imagem gerada pela Luci"
                                referrerPolicy="no-referrer"
                                className="w-full max-h-[420px] object-cover cursor-pointer"
                                onClick={() => setPreviewImage(safeGenImg)}
                              />
                              <div className="p-3 bg-[#11141c] border-t border-[#202735] flex items-center justify-between">
                                <span className="text-xs font-mono text-[#B4FF39] flex items-center gap-1.5">
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  Imagem gerada
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    onClick={() => setPreviewImage(safeGenImg)}
                                    className="px-2.5 py-1 rounded bg-[#1b2230] text-[11px] font-mono text-[#E8ECEF] hover:bg-[#252e42] transition flex items-center gap-1"
                                  >
                                    <Maximize2 className="w-3 h-3" />
                                    Ampliar
                                  </button>
                                  <a
                                    href={safeGenImg}
                                    download={`luci-imagem-${Date.now()}.png`}
                                    className="px-2.5 py-1 rounded bg-[#B4FF39] text-[11px] font-mono text-[#0D0F12] font-semibold hover:bg-[#c6ff5e] transition flex items-center gap-1"
                                  >
                                    <Download className="w-3 h-3" />
                                    Baixar
                                  </a>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {msg.artifacts && msg.artifacts.length > 0 && (
                          <div className="pt-3 space-y-2">
                            {msg.artifacts.map((art) => (
                              <div
                                key={art.id}
                                onClick={() => onSelectArtifact(art)}
                                className="bg-[#141822] border border-[#263142] hover:border-[#B4FF39] p-3.5 rounded-xl cursor-pointer flex items-center justify-between transition-colors group/art"
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-lg bg-[#B4FF39]/10 text-[#B4FF39] flex items-center justify-center">
                                    <Code2 className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <span className="text-xs font-semibold text-[#E8ECEF] block group-hover/art:text-[#B4FF39]">
                                      {art.title}
                                    </span>
                                    <span className="text-[10px] font-mono text-[#8A939E]">
                                      Ver artefacto ({art.language || art.type})
                                    </span>
                                  </div>
                                </div>
                                <span className="text-xs font-mono text-[#B4FF39]">Abrir →</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {luciState === 'thinking' && (
              <div className="flex justify-start animate-rise">
                <div className="px-4 py-2.5 rounded-2xl rounded-tl-sm bg-[#141822] border border-[#263142]">
                  <span className="font-mono text-xs text-[#B4FF39] tracking-wider think-dots">
                    a escrever
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Lightbox Image Preview Modal */}
      {(() => {
        const safePreviewSrc = sanitizeSafeImageSrc(previewImage);
        if (!safePreviewSrc) return null;
        return (
          <div
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setPreviewImage(null)}
          >
            <div
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={safePreviewSrc}
                alt="Visualização"
                referrerPolicy="no-referrer"
                className="max-h-[80vh] max-w-full rounded-2xl border border-[#B4FF39]/50 shadow-2xl object-contain"
              />
              <div className="flex items-center gap-3 mt-4">
                <a
                  href={safePreviewSrc}
                  download={`luci-asset-${Date.now()}.png`}
                  className="px-4 py-2 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs font-mono flex items-center gap-2 hover:bg-[#c8ff63] transition"
                >
                  <Download className="w-4 h-4" />
                  Baixar Ficheiro
                </a>
                <button
                  onClick={() => setPreviewImage(null)}
                  className="px-4 py-2 rounded-xl bg-[#1b2230] text-[#E8ECEF] text-xs font-mono hover:bg-[#252f42] transition"
                >
                  Fechar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Studio Image Generation Modal */}
      {showImagePromptModal && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowImagePromptModal(false)}
        >
          <div
            className="w-full max-w-lg bg-[#121620] border border-[#2b3548] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#212838] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#B4FF39]/10 text-[#B4FF39] flex items-center justify-center border border-[#B4FF39]/30">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-[#E8ECEF] text-base">Criar Imagem</h3>
                  <p className="text-[10px] font-mono text-[#8A939E]">
                    Descreve o estilo e a cena pretendida
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowImagePromptModal(false)}
                className="p-1 rounded-lg text-[#8A939E] hover:text-[#E8ECEF] hover:bg-[#1b2230] transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-mono text-[#8A939E] uppercase tracking-wider block mb-2">
                1. Estilo Visual
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStyle(st.id as any)}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      selectedStyle === st.id
                        ? 'bg-[#B4FF39]/10 border-[#B4FF39] text-[#E8ECEF]'
                        : 'bg-[#0f121a] border-[#242c3d] text-[#8A939E] hover:border-[#38455e]'
                    }`}
                  >
                    <div className="font-semibold text-xs text-[#E8ECEF] mb-1 truncate">
                      {st.label}
                    </div>
                    <p className="text-[10px] text-[#8A939E] leading-tight line-clamp-2">
                      {st.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-mono text-[#8A939E] uppercase tracking-wider">
                  2. Descrição da Cena
                </label>
                <button
                  type="button"
                  onClick={handleEnhancePrompt}
                  disabled={!imagePromptInput.trim() || isEnhancing}
                  className="text-xs font-mono text-[#B4FF39] hover:underline disabled:opacity-40 flex items-center gap-1"
                >
                  <Wand2 className={`w-3 h-3 ${isEnhancing ? 'animate-spin' : ''}`} />
                  {isEnhancing ? 'A melhorar...' : 'Melhorar descrição'}
                </button>
              </div>

              <textarea
                rows={3}
                value={imagePromptInput}
                onChange={(e) => setImagePromptInput(e.target.value)}
                placeholder="Descreve a imagem que pretendes criar..."
                className="w-full bg-[#0d1017] border border-[#273042] focus:border-[#B4FF39] rounded-xl p-3 text-sm text-[#E8ECEF] placeholder-[#8A939E] outline-none resize-none leading-relaxed transition-colors"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#212838]">
              <button
                onClick={() => setShowImagePromptModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-mono text-[#8A939E] hover:text-[#E8ECEF] transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleTriggerImagePrompt}
                disabled={!imagePromptInput.trim() || isBusy}
                className="px-5 py-2.5 rounded-xl bg-[#B4FF39] text-[#0D0F12] font-semibold text-xs font-mono flex items-center gap-2 hover:bg-[#c8ff63] disabled:opacity-50 transition"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Criar Imagem
              </button>
            </div>
          </div>
        </div>
      )}

      <CameraCaptureModal
        isOpen={showCameraModal}
        onClose={() => setShowCameraModal(false)}
        onCapture={(att) => setPendingAttachments((prev) => [...prev, att])}
      />

      {/* Composer Footer */}
      <footer className="max-w-4xl w-full mx-auto px-4 sm:px-6 pt-2 pb-4 border-t border-[#20252e] bg-[#0D0F12] relative">
        {/* Slash Commands Palette */}
        {isSlashActive && filteredSlashCommands.length > 0 && (
          <div className="mb-2 bg-[#12161f] border border-[#2a3345] rounded-xl shadow-2xl overflow-hidden">
            <div className="px-3 py-1.5 border-b border-[#1f2634] flex items-center justify-between text-[10px] font-mono text-[#8A939E] uppercase">
              <span>Comandos Rápidos</span>
              <span>↑↓ Enter / Tab</span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#1a202c]">
              {filteredSlashCommands.map((cmd, idx) => (
                <button
                  key={cmd.cmd}
                  type="button"
                  onClick={() => applySlashCommand(cmd)}
                  className={`w-full px-3 py-2 text-left flex items-center justify-between gap-3 transition-colors ${
                    idx === slashIndex ? 'bg-[#1c2333]' : 'hover:bg-[#171c28]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#B4FF39] whitespace-nowrap">
                      {cmd.cmd}
                    </span>
                    <span className="text-xs text-[#E8ECEF] font-medium truncate">
                      {cmd.label}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#8A939E] truncate hidden sm:inline">
                    {cmd.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {isListening && (
          <div className="flex items-center justify-between px-3.5 py-2 mb-2 rounded-xl bg-red-500/10 border border-red-500/40 text-red-400 text-xs font-mono">
            <span className="font-semibold text-[#F0F3F6]">
              Microfone ativo... podes falar normalmente.
            </span>
            <button
              type="button"
              onClick={onToggleMic}
              className="px-2.5 py-1 rounded-lg bg-red-500/25 hover:bg-red-500/40 text-white text-[11px] font-mono transition"
            >
              Concluir
            </button>
          </div>
        )}

        {pendingAttachments.length > 0 && (
          <div className="mb-2 p-2 bg-[#131720] border border-[#273040] rounded-xl space-y-2">
            <div className="flex flex-wrap gap-2">
              {pendingAttachments.map((att) => {
                const safeAttSrc = sanitizeSafeImageSrc(att.dataUrl);
                return (
                <div
                  key={att.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#1c2331] border border-[#313d52] text-xs text-[#E8ECEF]"
                >
                  {safeAttSrc ? (
                    <img
                      src={safeAttSrc}
                      alt={att.name || 'Anexo'}
                      referrerPolicy="no-referrer"
                      onClick={() => setPreviewImage(safeAttSrc)}
                      className="w-6 h-6 object-cover rounded cursor-pointer"
                    />
                  ) : (
                    <FileText className="w-4 h-4 text-[#B4FF39]" />
                  )}
                  <span className="truncate max-w-[140px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveAttachment(att.id)}
                    className="p-0.5 hover:text-red-400 text-[#8A939E] transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
              })}
            </div>

            {/* Quick Contextual Analysis Presets */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#202736]">
              <span className="text-[10px] font-mono text-[#8A939E] mr-1">Análise rápida:</span>
              {pendingAttachments.some((a) => Boolean(a.dataUrl)) ? (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleQuickAnalyzeAttachment(
                        'Lê esta embalagem ou medicamento com rigor absoluto: transcreve exatamente nome comercial, princípio ativo, dosagem, posologia e validade visíveis. Se alguma parte não estiver legível, indica claramente.'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors whitespace-nowrap"
                  >
                    Ler Embalagem / Medicamento
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleQuickAnalyzeAttachment(
                        'Extrai todo o texto, valores, datas e tabelas visíveis nesta imagem de forma estruturada.'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors whitespace-nowrap"
                  >
                    Extrair Texto / Dados
                  </button>
                  {canAccessAccount && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleQuickAnalyzeAttachment(
                          'Analisa esta imagem e cria uma tarefa ou lembrete em guardar_nota com os prazos e detalhes relevantes que identificares.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#B4FF39] transition-colors whitespace-nowrap"
                    >
                      Criar Tarefa da Imagem
                    </button>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleQuickAnalyzeAttachment(
                        'Resume este documento nos seus pontos-chave, decisões e conclusões práticas.'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors whitespace-nowrap"
                  >
                    Resumir Documento
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      handleQuickAnalyzeAttachment(
                        'Analisa este código ou ficheiro técnico, aponta possíveis falhas e sugere melhorias objetivas.'
                      )
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#E8ECEF] hover:text-[#B4FF39] transition-colors whitespace-nowrap"
                  >
                    Rever Código / Erros
                  </button>
                  {canAccessAccount && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        handleQuickAnalyzeAttachment(
                          'Extrai todas as tarefas e prazos acionáveis deste ficheiro e regista-as com guardar_nota.'
                        )
                      }
                      className="px-2.5 py-1 rounded-lg bg-[#19202d] border border-[#2b364a] hover:border-[#B4FF39]/60 text-[11px] font-mono text-[#B4FF39] transition-colors whitespace-nowrap"
                    >
                      Extrair Tarefas
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-end gap-2 bg-[#131720] border border-[#273040] focus-within:border-[#B4FF39] rounded-2xl p-2 pl-3 transition-colors"
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.md,.json,.js,.ts,.tsx,.py,.html,.css,.csv"
            onChange={handleFileSelect}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8A939E] hover:text-[#B4FF39] hover:bg-[#1a202c] transition flex-none"
            title="Anexar ficheiro ou imagem"
            aria-label="Anexar ficheiro"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowCameraModal(true)}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8A939E] hover:text-[#B4FF39] hover:bg-[#1a202c] transition flex-none"
            title="Abrir Câmara Direta (ler embalagens, documentos)"
            aria-label="Câmara direta"
          >
            <Camera className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowImagePromptModal(true)}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-[#8A939E] hover:text-[#B4FF39] hover:bg-[#1a202c] transition flex-none"
            title="Gerar imagem"
            aria-label="Gerar imagem"
          >
            <ImageIcon className="w-4 h-4" />
          </button>

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={handleInput}
            onKeyDown={handleKeyDown}
            placeholder="Escreve ou fala com a Luci..."
            className="flex-1 min-w-0 bg-transparent border-0 resize-none outline-none text-[14px] sm:text-[15px] text-[#E8ECEF] placeholder-[#8A939E] leading-relaxed py-1.5 max-h-[140px]"
          />

          <button
            type="button"
            onClick={onToggleMic}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all flex-none ${
              isListening
                ? 'bg-[#B4FF39] text-[#0D0F12] mic-active'
                : 'bg-[#1b2230] border border-[#2b3547] text-[#E8ECEF] hover:border-[#B4FF39]'
            }`}
            title="Microfone"
            aria-label="Microfone"
          >
            <Mic className="w-4 h-4" />
          </button>

          <button
            type="submit"
            disabled={isBusy || (!input.trim() && pendingAttachments.length === 0)}
            className="w-10 h-10 rounded-xl bg-[#B4FF39] text-[#0D0F12] flex items-center justify-center flex-none hover:bg-[#c4ff5a] disabled:bg-[#1b2230] disabled:text-[#8A939E] disabled:cursor-not-allowed transition-colors"
            title="Enviar mensagem"
            aria-label="Enviar"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {statusMessage && (
          <p className="text-[11px] font-mono text-[#8A939E] text-center mt-2 truncate">
            {statusMessage}
          </p>
        )}
        <p className="text-[11px] text-[#8A939E]/90 text-center mt-2 leading-snug">
          A Luci é uma IA e pode cometer erros.
        </p>
      </footer>
    </div>
  );
};
