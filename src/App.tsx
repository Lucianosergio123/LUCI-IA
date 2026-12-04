import { API_BASE } from './config';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition as NativeSpeech } from '@capacitor-community/speech-recognition';
import {
  Message,
  Conversation,
  MemoryEntry,
  NoteItem,
  AppSettings,
  LuciState,
  ArtifactItem,
  TraceItem,
  FileAttachment,
  WebSource,
  AuthUser,
  SmartDevice,
  HomeActionLog,
  PendingActionItem,
  WorkspaceCalendarEvent,
  WorkspaceEmailSummary,
  WorkspaceEmailDetail,
  WorkspaceDriveFile,
  DeviceCacheStats,
} from './types';
import { Sidebar, ActiveTab } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { MemoryTab } from './components/MemoryTab';
import { NotesTab } from './components/NotesTab';
import { SettingsTab } from './components/SettingsTab';
import { SmartHomeTab } from './components/SmartHomeTab';
import { WorkspaceTab } from './components/WorkspaceTab';
import { ArtifactViewer } from './components/ArtifactViewer';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { AuthModal, AuthModalView } from './components/AuthModal';
import { PlanUpgradeModal } from './components/PlanUpgradeModal';
import { FocusTimerBar, FocusTimerState, FocusPreset } from './components/FocusTimerBar';
import { SplashScreen } from './components/SplashScreen';
import { OfflineIndicator } from './components/PWAInstallButton';
import { sounds } from './utils/soundEffects';
import { safeEvaluateMath } from './utils/mathParser';
import {
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification,
} from './utils/notificationUtils';
import {
  readDeviceCache,
  writeDeviceCachePatch,
  queueOfflineSurveillanceAlert,
  drainOfflineSurveillanceAlerts,
  getDeviceCacheStats,
  clearDeviceCacheForUser,
} from './utils/deviceCache';
import { buildSpeechChunks, pickSpeechVoice, VoiceStyle } from './utils/speechUtils';
import { speakNative, stopNative, isNativeSpeech } from './utils/nativeSpeech';
import {
  WorkspaceAuthError,
  fetchCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvent,
  fetchGmailMessages,
  sendGmailMessage,
  fetchDriveFiles,
} from './utils/workspaceApi';
import {
  auth,
  isOwnerUser,
  getCurrentIdToken,
  setAuthRememberPersistence,
  signInWithGoogle,
  signInWithGoogleRedirect,
  consumeGoogleRedirectResult,
  signOutUser,
  connectGoogleWorkspace,
  getWorkspaceAccessToken,
  clearWorkspaceAccessToken,
  subscribeWorkspaceToken,
  upsertUserAccount,
  updateAccountPlanInCloud,
  updateAccountSettingsInCloud,
  saveConversationToCloud,
  deleteConversationFromCloud,
  saveMemoryToCloud,
  deleteMemoryFromCloud,
  saveNoteToCloud,
  deleteNoteFromCloud,
  saveSmartDeviceToCloud,
  deleteSmartDeviceFromCloud,
  appendHomeActionLogToCloud,
  subscribeUserData,
} from './firebase';

const DEFAULT_SETTINGS: AppSettings = {
  speechVoice: '',
  speechRate: 1.05,
  voiceStyle: 'human',
  autoSpeak: false,
  handsFree: false,
  soundEffects: true,
  tone: 'Direta e Eficiente',
  userName: '',
  timezone: 'Africa/Maputo',
  orbMode: 'normal',
  mode: 'server',
};

function createEmptyConversation(): Conversation {
  const now = new Date().toISOString();
  return {
    id: `c_${Date.now().toString(36)}`,
    title: 'Nova Conversa',
    createdAt: now,
    updatedAt: now,
    messages: [],
    pinned: false,
  };
}

function buildOwnerDefaultMemories(): MemoryEntry[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'm_owner_1',
      key: 'identidade_proprietario',
      value: 'Luciano Sérgio António, proprietário do sistema e engenheiro de tecnologia.',
      category: 'perfil',
      updatedAt: now,
    },
    {
      id: 'm_owner_2',
      key: 'estilo_de_comunicacao',
      value: 'Respostas diretas, precisas e de alto nível técnico quando solicitado.',
      category: 'preferencias',
      updatedAt: now,
    },
    {
      id: 'm_owner_3',
      key: 'fuso_horario_e_regiao',
      value: 'Fuso horário: Africa/Maputo. Idioma preferido: Português.',
      category: 'regras',
      updatedAt: now,
    },
  ];
}

function buildOwnerDefaultNotes(): NoteItem[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'n_owner_1',
      title: 'Integração da Casa Inteligente',
      content: 'Configurar URLs de bridge HTTP / câmaras IP em Casa Inteligente quando ligar o hardware local.',
      category: 'Casa',
      priority: 'normal',
      createdAt: now,
      completed: false,
    },
  ];
}

function buildOwnerDefaultDevices(): SmartDevice[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'dev_porta_principal',
      name: 'Porta Principal',
      room: 'Entrada',
      type: 'door',
      status: 'locked',
      batteryLevel: 94,
      requiresPin: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_portao_garagem',
      name: 'Portão da Garagem',
      room: 'Garagem',
      type: 'door',
      status: 'locked',
      batteryLevel: 88,
      requiresPin: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_camara_entrada',
      name: 'Câmara Entrada',
      room: 'Entrada',
      type: 'camera',
      status: 'recording',
      motionDetected: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_camara_garagem',
      name: 'Câmara Garagem',
      room: 'Garagem',
      type: 'camera',
      status: 'online',
      motionDetected: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_camara_jardim',
      name: 'Câmara Jardim',
      room: 'Exterior',
      type: 'camera',
      status: 'online',
      motionDetected: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_luz_sala',
      name: 'Iluminação Sala',
      room: 'Sala',
      type: 'light',
      status: 'on',
      brightness: 75,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_clima_sala',
      name: 'Climatização Sala',
      room: 'Sala',
      type: 'climate',
      status: 'on',
      temperature: 22,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_alarme_casa',
      name: 'Alarme Perimetral',
      room: 'Residência',
      type: 'alarm',
      status: 'armed',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function buildProStarterDevices(): SmartDevice[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'dev_pro_porta_entrada',
      name: 'Porta Entrada',
      room: 'Entrada',
      type: 'door',
      status: 'locked',
      batteryLevel: 96,
      requiresPin: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_pro_camara_entrada',
      name: 'Câmara Entrada',
      room: 'Entrada',
      type: 'camera',
      status: 'online',
      motionDetected: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'dev_pro_alarme',
      name: 'Alarme Principal',
      room: 'Casa',
      type: 'alarm',
      status: 'armed',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

let uidCounter = 0;
function uid(prefix: string): string {
  uidCounter = (uidCounter + 1) % 100000;
  const rnd =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${rnd}`;
}

function dedupeById<T extends { id: string }>(items: T[], prefix: string): T[] {
  const seen = new Set<string>();
  return items.map((item) => {
    let nextId = typeof item.id === 'string' && item.id ? item.id : uid(prefix);
    while (seen.has(nextId)) {
      nextId = uid(prefix);
    }
    seen.add(nextId);
    return nextId === item.id ? item : { ...item, id: nextId };
  });
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    try {
      const saved = localStorage.getItem('luci_public_conversations');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sanitized: Conversation[] = parsed.map((conv: any) => ({
            ...conv,
            id: typeof conv?.id === 'string' && conv.id ? conv.id : uid('c'),
            title: typeof conv?.title === 'string' && conv.title ? conv.title : 'Nova Conversa',
            createdAt: typeof conv?.createdAt === 'string' ? conv.createdAt : new Date().toISOString(),
            updatedAt: typeof conv?.updatedAt === 'string' ? conv.updatedAt : new Date().toISOString(),
            messages: dedupeById(
              Array.isArray(conv?.messages)
                ? conv.messages.map((m: any) => ({
                    ...m,
                    id: typeof m?.id === 'string' && m.id ? m.id : uid('m'),
                    role: m?.role === 'user' ? 'user' : 'luci',
                    timestamp: typeof m?.timestamp === 'string' ? m.timestamp : '',
                    content: String(m?.content || '').trim(),
                  }))
                : [],
              'm'
            ),
          }));
          const dedupedConvs = dedupeById(sanitized, 'c');
          if (dedupedConvs[0] && dedupedConvs[0].messages.length > 0) {
            return [createEmptyConversation(), ...dedupedConvs];
          }
          return dedupedConvs;
        }
      }
      return [createEmptyConversation()];
    } catch {
      return [createEmptyConversation()];
    }
  });

  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    return conversations[0]?.id || 'c_default';
  });

  // Owner-only private state — always starts empty until verified Owner login
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [smartDevices, setSmartDevices] = useState<SmartDevice[]>([]);
  const [homeLogs, setHomeLogs] = useState<HomeActionLog[]>([]);

  const [settings, setSettings] = useState<AppSettings>(() => {
    try {
      const saved = localStorage.getItem('luci_settings');
      if (saved) {
        const parsed = JSON.parse(saved) || {};
        return {
          ...DEFAULT_SETTINGS,
          speechVoice: typeof parsed.speechVoice === 'string' ? parsed.speechVoice : '',
          speechRate:
            typeof parsed.speechRate === 'number' && isFinite(parsed.speechRate)
              ? parsed.speechRate
              : DEFAULT_SETTINGS.speechRate,
          voiceStyle: parsed.voiceStyle === 'robotic' ? 'robotic' : 'human',
          autoSpeak: typeof parsed.autoSpeak === 'boolean' ? parsed.autoSpeak : false,
          handsFree: typeof parsed.handsFree === 'boolean' ? parsed.handsFree : false,
          soundEffects: typeof parsed.soundEffects === 'boolean' ? parsed.soundEffects : true,
          tone: parsed.tone || DEFAULT_SETTINGS.tone,
          userName: '',
          timezone: typeof parsed.timezone === 'string' ? parsed.timezone : DEFAULT_SETTINGS.timezone,
          orbMode: ['normal', 'compact', 'expanded'].includes(parsed.orbMode)
            ? parsed.orbMode
            : DEFAULT_SETTINGS.orbMode,
          mode: 'server',
        };
      }
      return DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  // UI States
  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [input, setInput] = useState('');
  const [luciState, setLuciState] = useState<LuciState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [speechBump, setSpeechBump] = useState(0);
  const [isBusy, setIsBusy] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [serverOnline, setServerOnline] = useState(true);
  const [statusMessage, setStatusMessage] = useState('');
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactItem | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [serverVerified, setServerVerified] = useState<boolean | null>(null);
  const [isNetworkOnline, setIsNetworkOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [showSplash, setShowSplash] = useState(true);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalView, setAuthModalView] = useState<AuthModalView>('login');
  const [authPendingEmail, setAuthPendingEmail] = useState('');
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [planToken, setPlanToken] = useState('');
  const [otpToken, setOtpToken] = useState('');
  const [cacheStats, setCacheStats] = useState<DeviceCacheStats | null>(null);
  const [offlineAlertCount, setOfflineAlertCount] = useState(0);
  const [focusTimer, setFocusTimer] = useState<FocusTimerState>({
    isOpen: false,
    isRunning: false,
    preset: 'focus25',
    secondsLeft: 25 * 60,
    linkedNoteId: null,
    completedSession: false,
  });

  // Owner-only Google Workspace state (access token cached purely in memory)
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [workspaceConnecting, setWorkspaceConnecting] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [workspaceEvents, setWorkspaceEvents] = useState<WorkspaceCalendarEvent[]>([]);
  const [workspaceEmails, setWorkspaceEmails] = useState<WorkspaceEmailSummary[]>([]);
  const [workspaceDriveFiles, setWorkspaceDriveFiles] = useState<WorkspaceDriveFile[]>([]);

  const isOwner = isOwnerUser(user);
  const isAuthenticated = Boolean(user && (user.emailVerified || Boolean(otpToken)));
  const hasSurveillanceAccess = Boolean(
    isOwner || (isAuthenticated && user?.plan === 'pro' && user?.planStatus !== 'inactive')
  );

  const micStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const recognitionRef = useRef<any>(null);
  const animFrameRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const speechSessionRef = useRef(0);
  const speechTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handsFreeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startListeningRef = useRef<() => void>(() => {});
  const prevDevicesSnapshotRef = useRef<Map<string, SmartDevice>>(new Map());
  const surveillanceInitRef = useRef(false);

  const latestConversationsRef = useRef<Conversation[]>(conversations);
  latestConversationsRef.current = conversations;
  const latestSettingsRef = useRef<AppSettings>(settings);
  latestSettingsRef.current = settings;
  const activeConversationIdRef = useRef<string>(activeConversationId);
  activeConversationIdRef.current = activeConversationId;
  const activeTabRef = useRef<ActiveTab>(activeTab);
  activeTabRef.current = activeTab;
  const isOwnerRef = useRef<boolean>(isOwner);
  isOwnerRef.current = isOwner;
  const hasSurveillanceAccessRef = useRef<boolean>(hasSurveillanceAccess);
  hasSurveillanceAccessRef.current = hasSurveillanceAccess;
  const planTokenRef = useRef<string>(planToken);
  planTokenRef.current = planToken;
  const otpTokenRef = useRef<string>(otpToken);
  otpTokenRef.current = otpToken;
  const otpPendingRef = useRef<boolean>(false);
  const pendingFirebaseUserRef = useRef<any>(null);
  const activeAuthSeqRef = useRef<number>(0);
  const isNetworkOnlineRef = useRef<boolean>(isNetworkOnline);
  isNetworkOnlineRef.current = isNetworkOnline;

  useEffect(() => {
    sounds.enabled = settings.soundEffects;
  }, [settings.soundEffects]);

  // Enforce tab access rules cleanly across Public, Pro Surveillance, and Owner tiers
  useEffect(() => {
    if (!isAuthenticated && activeTab !== 'chat') {
      setActiveTab('chat');
      return;
    }
    if (activeTab === 'workspace' && !isOwner) {
      setActiveTab('chat');
    }
    if (activeTab === 'smarthome' && !hasSurveillanceAccess) {
      setActiveTab('chat');
    }
  }, [isAuthenticated, isOwner, hasSurveillanceAccess, activeTab]);

  // Handle Service Worker notification click routing & ?tab=smarthome URL param
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'smarthome' && hasSurveillanceAccessRef.current) {
      setActiveTab('smarthome');
    }
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_CLICK' && typeof event.data?.url === 'string') {
        if (event.data.url.includes('tab=smarthome') && hasSurveillanceAccessRef.current) {
          setActiveTab('smarthome');
        }
      }
    };
    navigator.serviceWorker?.addEventListener?.('message', onSwMessage);
    return () => {
      navigator.serviceWorker?.removeEventListener?.('message', onSwMessage);
    };
  }, []);

  // Clean up legacy localStorage keys that previously leaked owner defaults
  useEffect(() => {
    try {
      localStorage.removeItem('luci_memories');
      localStorage.removeItem('luci_notes');
      localStorage.removeItem('luci_conversations');
    } catch {}
  }, []);

  // Network online/offline tracking
  useEffect(() => {
    const goOnline = () => setIsNetworkOnline(true);
    const goOffline = () => setIsNetworkOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Global search keyboard shortcut (Ctrl+K / Cmd+K)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const completeFirebaseLoginSession = useCallback(
    async (firebaseUser: any, activeOtpToken = otpTokenRef.current) => {
      const seq = ++activeAuthSeqRef.current;
      const verifiedOwner = isOwnerUser(firebaseUser);
      prevDevicesSnapshotRef.current = new Map();
      surveillanceInitRef.current = false;

      // 1. Hydrate immediately from this device's local IndexedDB cache for instant offline-first boot
      const cached = await readDeviceCache(firebaseUser.uid);
      if (seq !== activeAuthSeqRef.current) return;

      if (cached) {
        if (cached.conversations && cached.conversations.length > 0) {
          setConversations((prev) => {
            const activeEmpty = prev.find(
              (c) => c.id === activeConversationIdRef.current && c.messages.length === 0
            );
            const cachedIds = new Set(cached.conversations!.map((c) => c.id));
            return activeEmpty && !cachedIds.has(activeEmpty.id)
              ? [activeEmpty, ...cached.conversations!]
              : cached.conversations!;
          });
        }
        if (cached.memories && cached.memories.length > 0) {
          setMemories(cached.memories);
        }
        if (cached.notes && cached.notes.length > 0) {
          setNotes(cached.notes);
        }
        const cachedPro =
          verifiedOwner || (cached.plan === 'pro' && cached.planStatus !== 'inactive');
        if (cachedPro) {
          if (cached.smartDevices && cached.smartDevices.length > 0) {
            setSmartDevices(cached.smartDevices);
          }
          if (cached.homeLogs && cached.homeLogs.length > 0) {
            setHomeLogs(cached.homeLogs);
          }
        }
      }

      const initialPlan = verifiedOwner ? 'pro' : cached?.plan === 'pro' ? 'pro' : 'free';
      const initialPlanStatus = verifiedOwner
        ? 'active'
        : cached?.planStatus && ['active', 'trial'].includes(cached.planStatus)
          ? cached.planStatus
          : 'inactive';

      const authProfile: AuthUser = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: firebaseUser.displayName || 'Utilizador',
        photoURL: firebaseUser.photoURL || undefined,
        emailVerified: Boolean(firebaseUser.emailVerified),
        role: verifiedOwner ? 'owner' : 'user',
        plan: initialPlan,
        planStatus: initialPlanStatus,
      };

      setUser(authProfile);
      setAuthError(null);
      setAuthModalOpen(false);
      setAuthLoading(false);

      if (!verifiedOwner) {
        clearWorkspaceAccessToken();
        setWorkspaceEvents([]);
        setWorkspaceEmails([]);
        setWorkspaceDriveFiles([]);
      }
      setStatusMessage('');

      // 2. Sync Cloud Account Profile & Plan (apenas quando Firebase email_verified está ativo)
      if (firebaseUser.emailVerified) {
        try {
          const profile = await upsertUserAccount(firebaseUser, latestSettingsRef.current);
          if (seq !== activeAuthSeqRef.current) return;
          if (profile) {
            setSettings((prev) => ({
              ...prev,
              ...profile.settings,
              userName:
                profile.settings.userName ||
                (verifiedOwner ? 'Luciano' : firebaseUser.displayName || 'Utilizador'),
            }));
            setUser((prev) =>
              prev && prev.uid === firebaseUser.uid
                ? { ...prev, plan: profile.plan, planStatus: profile.planStatus }
                : prev
            );
            writeDeviceCachePatch(firebaseUser.uid, {
              plan: profile.plan,
              planStatus: profile.planStatus,
            }).catch(() => {});
          }
        } catch {}
      }

      // 3. Verify session & signed entitlement token on backend
      try {
        const freshToken = await firebaseUser.getIdToken();
        const sessionRes = await fetch(API_BASE + '/api/auth/session', {
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${freshToken}`,
            ...(activeOtpToken ? { 'X-Luci-Otp-Token': activeOtpToken } : {}),
          },
        });
        if (seq !== activeAuthSeqRef.current) return;
        if (sessionRes.ok) {
          const sessionJson = await sessionRes.json();
          setServerVerified(Boolean(sessionJson?.authenticated));
          if (typeof sessionJson?.planToken === 'string') {
            setPlanToken(sessionJson.planToken);
          }
          if (sessionJson?.plan && sessionJson?.planStatus) {
            setUser((prev) =>
              prev && prev.uid === firebaseUser.uid
                ? {
                    ...prev,
                    role: sessionJson.role === 'owner' ? 'owner' : 'user',
                    plan: sessionJson.plan,
                    planStatus: sessionJson.planStatus,
                  }
                : prev
            );
          }
        }
      } catch {
        setServerVerified(false);
      }

      // 5. Load per-device cache statistics
      try {
        const stats = await getDeviceCacheStats(firebaseUser.uid);
        if (seq !== activeAuthSeqRef.current) return;
        setCacheStats(stats);
        setOfflineAlertCount(stats.queuedOfflineAlerts);
      } catch {}
    },
    []
  );

  // Firebase Auth listener with instant local-first per-device cache hydration & role resolution
  useEffect(() => {
    consumeGoogleRedirectResult();

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      activeAuthSeqRef.current += 1;

      if (!firebaseUser) {
        pendingFirebaseUserRef.current = null;
        setUser(null);
        setPlanToken('');
        setOtpToken('');
        setCacheStats(null);
        setOfflineAlertCount(0);
        setServerVerified(null);
        setMemories([]);
        setNotes([]);
        setSmartDevices([]);
        setHomeLogs([]);
        prevDevicesSnapshotRef.current = new Map();
        surveillanceInitRef.current = false;
        clearWorkspaceAccessToken();
        setWorkspaceEvents([]);
        setWorkspaceEmails([]);
        setWorkspaceDriveFiles([]);
        setActiveTab('chat');
        setAuthLoading(false);
        return;
      }

      // Se o utilizador acabou de submeter e-mail+palavra-passe, aguarda a conclusão do OTP de 4 dígitos
      if (otpPendingRef.current) {
        pendingFirebaseUserRef.current = firebaseUser;
        setAuthLoading(false);
        return;
      }

      if (!firebaseUser.emailVerified && !otpTokenRef.current) {
        pendingFirebaseUserRef.current = firebaseUser;
        setUser(null);
        setPlanToken('');
        setCacheStats(null);
        setOfflineAlertCount(0);
        setMemories([]);
        setNotes([]);
        setSmartDevices([]);
        setHomeLogs([]);
        prevDevicesSnapshotRef.current = new Map();
        surveillanceInitRef.current = false;
        clearWorkspaceAccessToken();
        setAuthPendingEmail(firebaseUser.email || '');
        setAuthModalView('verify');
        setAuthModalOpen(true);
        setAuthError(null);
        setAuthLoading(false);
        return;
      }

      await completeFirebaseLoginSession(firebaseUser, otpTokenRef.current);
    });

    return () => {
      activeAuthSeqRef.current += 1;
      unsubAuth();
    };
  }, [completeFirebaseLoginSession]);

  // Reactive Firestore subscription keyed by UID & effective plan tier (updates automatically on Pro upgrade)
  useEffect(() => {
    const uidCurrent = user?.uid;
    if (!uidCurrent || !user?.emailVerified) return;

    const unsubCloud = subscribeUserData(
      uidCurrent,
      { isOwner, hasSurveillanceAccess },
      {
        onConversations: (cloudConvs, isFirst) => {
          if (isFirst && cloudConvs.length === 0) {
            const nonEmptyLocal = latestConversationsRef.current.filter((c) => c.messages.length > 0);
            nonEmptyLocal.forEach((c) => {
              saveConversationToCloud(uidCurrent, c).catch(() => {});
            });
            return;
          }
          if (cloudConvs.length > 0) {
            setConversations((prev) => {
              const activeEmpty = prev.find(
                (c) => c.id === activeConversationIdRef.current && c.messages.length === 0
              );
              const cloudIds = new Set(cloudConvs.map((c) => c.id));
              return activeEmpty && !cloudIds.has(activeEmpty.id)
                ? [activeEmpty, ...cloudConvs]
                : cloudConvs;
            });
          }
        },
        onMemories: (cloudMems, isFirst) => {
          if (isFirst && cloudMems.length === 0 && isOwner) {
            const defaults = buildOwnerDefaultMemories();
            setMemories(defaults);
            defaults.forEach((m) => saveMemoryToCloud(uidCurrent, m).catch(() => {}));
            return;
          }
          setMemories(cloudMems);
        },
        onNotes: (cloudNotes, isFirst) => {
          if (isFirst && cloudNotes.length === 0 && isOwner) {
            const defaults = buildOwnerDefaultNotes();
            setNotes(defaults);
            defaults.forEach((n) => saveNoteToCloud(uidCurrent, n).catch(() => {}));
            return;
          }
          setNotes(cloudNotes);
        },
        onDevices: (cloudDevices, isFirst) => {
          if (!hasSurveillanceAccess) return;
          if (isFirst && cloudDevices.length === 0) {
            const defaults = isOwner ? buildOwnerDefaultDevices() : buildProStarterDevices();
            setSmartDevices(defaults);
            defaults.forEach((d) => saveSmartDeviceToCloud(uidCurrent, d, isOwner).catch(() => {}));
            return;
          }
          setSmartDevices(cloudDevices);
        },
        onHomeLogs: (cloudLogs) => {
          if (!hasSurveillanceAccess) return;
          setHomeLogs((prev) => {
            // Preserve local offline-queued logs not yet written to cloud
            const cloudIds = new Set(cloudLogs.map((l) => l.id));
            const localUnsynced = prev.filter((l) => l.id.startsWith('off_') && !cloudIds.has(l.id));
            return [...localUnsynced, ...cloudLogs];
          });
        },
      }
    );

    return () => {
      unsubCloud();
    };
  }, [user?.uid, user?.emailVerified, isOwner, hasSurveillanceAccess]);

  const handleOpenLogin = () => {
    setAuthError(null);
    setAuthModalView('login');
    setAuthModalOpen(true);
  };

  const handleGoogleLogin = async (rememberSession: boolean) => {
    setAuthError(null);
    await setAuthRememberPersistence(rememberSession);
    try {
      await signInWithGoogle();
      sounds.playSuccess();
      showNotice('Sessão iniciada.');
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        throw new Error('Janela de login fechada antes de concluir.');
      } else if (
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') &&
        Capacitor.isNativePlatform()
      ) {
        await signInWithGoogleRedirect();
      } else if (code === 'auth/popup-blocked') {
        throw new Error('O navegador bloqueou a janela de login. Permite popups para continuar.');
      } else if (code === 'auth/network-request-failed') {
        throw new Error('Sem ligação à internet para autenticar.');
      } else {
        throw new Error('Não foi possível iniciar sessão com Google agora.');
      }
    }
  };

  const handleBeginOtpAuth = () => {
    otpPendingRef.current = true;
    setOtpToken('');
    otpTokenRef.current = '';
  };

  const handleRequireOtp = (targetEmail: string) => {
    otpPendingRef.current = true;
    setOtpToken('');
    otpTokenRef.current = '';
    setAuthPendingEmail(targetEmail);
    setAuthModalView('verify');
  };

  const handleOtpVerified = (nextOtpToken: string) => {
    otpPendingRef.current = false;
    setOtpToken(nextOtpToken);
    otpTokenRef.current = nextOtpToken;
    setAuthModalOpen(false);
    sounds.playSuccess();
    showNotice('Sessão verificada e iniciada.');
    const targetUser = pendingFirebaseUserRef.current || auth.currentUser;
    pendingFirebaseUserRef.current = null;
    if (targetUser) {
      void completeFirebaseLoginSession(targetUser, nextOtpToken);
    }
  };

  const handleCancelOtp = async (restoreView?: AuthModalView) => {
    otpPendingRef.current = false;
    pendingFirebaseUserRef.current = null;
    setOtpToken('');
    otpTokenRef.current = '';
    if (restoreView) {
      setAuthModalView(restoreView);
    }
    if (auth.currentUser) {
      await signOutUser().catch(() => {});
    }
  };

  const handleLogout = async () => {
    try {
      otpPendingRef.current = false;
      pendingFirebaseUserRef.current = null;
      await fetch(API_BASE + '/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      }).catch(() => {});
      await signOutUser();
      setAuthError(null);
      setPlanToken('');
      setOtpToken('');
      otpTokenRef.current = '';
      setCacheStats(null);
      setOfflineAlertCount(0);
      setMemories([]);
      setNotes([]);
      setSmartDevices([]);
      setHomeLogs([]);
      prevDevicesSnapshotRef.current = new Map();
      surveillanceInitRef.current = false;
      setWorkspaceEvents([]);
      setWorkspaceEmails([]);
      setWorkspaceDriveFiles([]);
      setWorkspaceError(null);
      setActiveTab('chat');
      const fresh = createEmptyConversation();
      setConversations([fresh]);
      setActiveConversationId(fresh.id);
      setStatusMessage('');
      try {
        localStorage.removeItem('luci_public_conversations');
      } catch {}
    } catch {
      setAuthError('Erro ao terminar sessão.');
    }
  };

  useEffect(() => {
    const unsub = subscribeWorkspaceToken((tok) => {
      setWorkspaceToken(tok);
      if (!tok) {
        setWorkspaceEvents([]);
        setWorkspaceEmails([]);
        setWorkspaceDriveFiles([]);
      }
    });
    return unsub;
  }, []);

  const handleWorkspaceTokenExpired = () => {
    clearWorkspaceAccessToken();
    setWorkspaceError(
      'A sessão do Google Workspace expirou. Clica em "Sign in with Google" para renovar o acesso.'
    );
  };

  const loadWorkspaceData = async (tokenOverride?: string) => {
    const token = tokenOverride || getWorkspaceAccessToken();
    if (!token || !isOwnerRef.current) return;
    setWorkspaceLoading(true);
    setWorkspaceError(null);
    try {
      const [eventsList, emailsList, driveList] = await Promise.all([
        fetchCalendarEvents(token, 15),
        fetchGmailMessages(token, '', 12),
        fetchDriveFiles(token, '', 15),
      ]);
      setWorkspaceEvents(eventsList);
      setWorkspaceEmails(emailsList);
      setWorkspaceDriveFiles(driveList);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Não foi possível carregar dados do Google Workspace.');
      }
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleConnectWorkspace = async () => {
    if (!isOwnerRef.current) return;
    setWorkspaceConnecting(true);
    setWorkspaceError(null);
    try {
      const token = await connectGoogleWorkspace();
      await loadWorkspaceData(token);
      sounds.playSuccess();
      showNotice('Google Workspace ligado com sucesso.');
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setWorkspaceError('Janela de autorização Google fechada antes de concluir.');
      } else if (code === 'auth/popup-blocked') {
        setWorkspaceError('O navegador bloqueou o popup de autorização. Permite popups para continuar.');
      } else {
        setWorkspaceError(err?.message || 'Não foi possível autorizar o Google Workspace.');
      }
    } finally {
      setWorkspaceConnecting(false);
    }
  };

  const handleDisconnectWorkspace = () => {
    clearWorkspaceAccessToken();
    setWorkspaceError(null);
    showNotice('Acesso Google Workspace desligado nesta sessão.');
  };

  const handleWorkspaceCreateEvent = async (input: {
    summary: string;
    startIso: string;
    endIso?: string;
    location?: string;
    description?: string;
  }) => {
    const token = getWorkspaceAccessToken();
    if (!token || !isOwner) return;
    try {
      await createCalendarEvent(token, { ...input, timeZone: settings.timezone });
      const updated = await fetchCalendarEvents(token, 15);
      setWorkspaceEvents(updated);
      sounds.playSuccess();
      showNotice(`Evento "${input.summary}" criado na Agenda Google.`);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Falha ao criar evento na Agenda.');
      }
    }
  };

  const handleWorkspaceDeleteEvent = async (eventId: string) => {
    const token = getWorkspaceAccessToken();
    if (!token || !isOwner) return;
    try {
      await deleteCalendarEvent(token, eventId);
      setWorkspaceEvents((prev) => prev.filter((e) => e.id !== eventId));
      sounds.playSuccess();
      showNotice('Evento removido da Agenda Google.');
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Falha ao apagar evento.');
      }
    }
  };

  const handleWorkspaceSendEmail = async (input: { to: string; subject: string; body: string }) => {
    const token = getWorkspaceAccessToken();
    if (!token || !isOwner) return;
    try {
      await sendGmailMessage(token, input);
      const updated = await fetchGmailMessages(token, '', 12);
      setWorkspaceEmails(updated);
      sounds.playSuccess();
      showNotice(`E-mail enviado para ${input.to}.`);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Falha ao enviar e-mail.');
      }
    }
  };

  const handleWorkspaceSearchGmail = async (query: string) => {
    const token = getWorkspaceAccessToken();
    if (!token || !isOwner) return;
    setWorkspaceLoading(true);
    try {
      const updated = await fetchGmailMessages(token, query, 12);
      setWorkspaceEmails(updated);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Erro ao pesquisar no Gmail.');
      }
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const handleWorkspaceSearchDrive = async (query: string) => {
    const token = getWorkspaceAccessToken();
    if (!token || !isOwner) return;
    setWorkspaceLoading(true);
    try {
      const updated = await fetchDriveFiles(token, query, 15);
      setWorkspaceDriveFiles(updated);
    } catch (err: any) {
      if (err instanceof WorkspaceAuthError) {
        handleWorkspaceTokenExpired();
      } else {
        setWorkspaceError(err?.message || 'Erro ao pesquisar no Google Drive.');
      }
    } finally {
      setWorkspaceLoading(false);
    }
  };

  // Persist only non-sensitive public session chats when signed out
  useEffect(() => {
    if (!user) {
      try {
        localStorage.setItem('luci_public_conversations', JSON.stringify(conversations));
      } catch {}
    }
  }, [conversations, user]);

  useEffect(() => {
    try {
      const toSave = { ...settings, userName: '' };
      localStorage.setItem('luci_settings', JSON.stringify(toSave));
    } catch {}
  }, [settings]);

  // Check server health
  useEffect(() => {
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const checkHealth = (attempt = 0) => {
      fetch(API_BASE + '/api/health')
        .then((res) => {
          if (!res.ok) throw new Error('Health check failed');
          return res.json();
        })
        .then((data) => {
          if (!cancelled) {
            setServerOnline(Boolean(data.hasGeminiKey));
          }
        })
        .catch(() => {
          if (cancelled) return;
          if (attempt === 0) {
            retryTimer = setTimeout(() => checkHealth(1), 1500);
          } else {
            setServerOnline(false);
          }
        });
    };

    checkHealth(0);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const updateVoices = () => {
        setAvailableVoices(window.speechSynthesis.getVoices());
      };
      updateVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', updateVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', updateVoices);
      };
    }
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (speechTimerRef.current) clearTimeout(speechTimerRef.current);
      if (handsFreeTimerRef.current) clearTimeout(handsFreeTimerRef.current);
      speechSessionRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Real-time deadline & Google Calendar event alert watcher (online & offline via SW)
  useEffect(() => {
    if (!isAuthenticated || !user || (notes.length === 0 && workspaceEvents.length === 0)) return;

    const checkDueReminders = () => {
      const now = Date.now();
      let alertedMap: Record<string, number> = {};
      try {
        alertedMap = JSON.parse(localStorage.getItem('luci_due_alerts_v1') || '{}') || {};
      } catch {}

      let changed = false;
      for (const n of notes) {
        if (n.completed || !n.dueAt) continue;
        const dueMs = Date.parse(n.dueAt);
        if (Number.isNaN(dueMs)) continue;
        const key = `${user.uid}:${n.id}:${n.dueAt}`;
        if (dueMs <= now && dueMs >= now - 15 * 60_000 && !alertedMap[key]) {
          alertedMap[key] = now;
          changed = true;
          showNotice(`Lembrete de prazo: "${n.title}"`);
          sounds.playSuccess();
          void sendBrowserNotification(
            'Luci · Lembrete de Prazo',
            n.title + (n.content ? ` — ${n.content.slice(0, 90)}` : ''),
            `note-${key}`
          );
        }
      }

      if (isOwner) {
        for (const ev of workspaceEvents) {
          if (!ev.start || ev.allDay) continue;
          const startMs = Date.parse(ev.start);
          if (Number.isNaN(startMs)) continue;
          const diffMs = startMs - now;
          const key = `gcal:${ev.id}:${ev.start}`;
          if (diffMs >= -60_000 && diffMs <= 10 * 60_000 && !alertedMap[key]) {
            alertedMap[key] = now;
            changed = true;
            const mins = Math.max(0, Math.round(diffMs / 60_000));
            const whenMsg = mins <= 0 ? 'a começar agora' : `em ${mins} min`;
            showNotice(`Agenda Google (${whenMsg}): "${ev.summary}"`);
            sounds.playSuccess();
            void sendBrowserNotification(
              `Agenda Google · ${whenMsg}`,
              ev.summary + (ev.location ? ` (${ev.location})` : ''),
              key
            );
          }
        }
      }

      if (changed) {
        const cutoff = now - 7 * 24 * 60 * 60 * 1000;
        const pruned: Record<string, number> = {};
        for (const [k, ts] of Object.entries(alertedMap)) {
          if (typeof ts === 'number' && ts >= cutoff) pruned[k] = ts;
        }
        try {
          localStorage.setItem('luci_due_alerts_v1', JSON.stringify(pruned));
        } catch {}
      }
    };

    checkDueReminders();
    const timer = setInterval(checkDueReminders, 30_000);
    return () => clearInterval(timer);
  }, [isAuthenticated, isOwner, user, notes, workspaceEvents]);

  // Proactive Online & Offline Surveillance Alert Watcher (Paid Pro & Owner only)
  useEffect(() => {
    if (!hasSurveillanceAccess || !user) return;
    if (!surveillanceInitRef.current) {
      if (smartDevices.length > 0) {
        const initial = new Map<string, SmartDevice>();
        smartDevices.forEach((d) => initial.set(d.id, d));
        prevDevicesSnapshotRef.current = initial;
        surveillanceInitRef.current = true;
      }
      return;
    }

    const prevMap = prevDevicesSnapshotRef.current;
    const alertsToEmit: Array<{
      device: SmartDevice;
      title: string;
      body: string;
      tag: string;
    }> = [];

    for (const dev of smartDevices) {
      const prev = prevMap.get(dev.id);
      if (!prev) continue;

      if (dev.motionDetected && !prev.motionDetected) {
        alertsToEmit.push({
          device: dev,
          title: `Luci Vigilância · Movimento (${dev.room})`,
          body: `Movimento detetado em ${dev.name}.`,
          tag: `motion-${dev.id}`,
        });
      }
      if (dev.type === 'door' && dev.status === 'unlocked' && prev.status === 'locked') {
        alertsToEmit.push({
          device: dev,
          title: `Luci Vigilância · Acesso Aberto`,
          body: `${dev.name} (${dev.room}) foi destrancada.`,
          tag: `door-${dev.id}`,
        });
      }
      if (dev.type === 'alarm' && dev.status !== 'armed' && prev.status === 'armed') {
        alertsToEmit.push({
          device: dev,
          title: `Luci Vigilância · Alarme Desarmado`,
          body: `${dev.name} foi desarmado.`,
          tag: `alarm-${dev.id}`,
        });
      }
      if (
        dev.status === 'offline' &&
        prev.status !== 'offline' &&
        ['camera', 'door', 'alarm'].includes(dev.type)
      ) {
        alertsToEmit.push({
          device: dev,
          title: `Luci Vigilância · Dispositivo Offline`,
          body: `${dev.name} (${dev.room}) perdeu ligação.`,
          tag: `offline-${dev.id}`,
        });
      }
      if (
        typeof dev.batteryLevel === 'number' &&
        dev.batteryLevel <= 20 &&
        (typeof prev.batteryLevel !== 'number' || prev.batteryLevel > 20)
      ) {
        alertsToEmit.push({
          device: dev,
          title: `Luci Vigilância · Bateria Baixa`,
          body: `${dev.name} atingiu ${dev.batteryLevel}% de bateria.`,
          tag: `battery-${dev.id}`,
        });
      }
    }

    const nextMap = new Map<string, SmartDevice>();
    smartDevices.forEach((d) => nextMap.set(d.id, d));
    prevDevicesSnapshotRef.current = nextMap;

    for (const al of alertsToEmit) {
      showNotice(al.body);
      sounds.playSuccess();
      void sendBrowserNotification(al.title, al.body, al.tag, {
        url: '/?tab=smarthome',
        requireInteraction: true,
      });
      if (!isNetworkOnlineRef.current) {
        const offlineEntry: HomeActionLog = {
          id: `off_${uid('al')}`,
          deviceId: al.device.id,
          deviceName: al.device.name,
          action: 'Alerta Offline Detetado',
          actor: 'luci',
          status: 'success',
          detail: al.body,
          createdAt: new Date().toISOString(),
        };
        queueOfflineSurveillanceAlert(user.uid, offlineEntry)
          .then(() => getDeviceCacheStats(user.uid))
          .then((stats) => {
            setCacheStats(stats);
            setOfflineAlertCount(stats.queuedOfflineAlerts);
          })
          .catch(() => {});
        setHomeLogs((prev) => {
          const updatedLogs = [offlineEntry, ...prev];
          writeDeviceCachePatch(user.uid, { homeLogs: updatedLogs }).catch(() => {});
          return updatedLogs;
        });
      }
    }
  }, [smartDevices, hasSurveillanceAccess, user]);

  // Drain & synchronize offline surveillance alerts to Firestore once back online
  useEffect(() => {
    if (!isNetworkOnline || !hasSurveillanceAccess || !user) return;
    let cancelled = false;
    (async () => {
      const queued = await drainOfflineSurveillanceAlerts(user.uid);
      if (cancelled || queued.length === 0) return;
      for (const entry of queued) {
        await appendHomeActionLogToCloud(user.uid, entry, isOwner).catch(() => {});
      }
      const stats = await getDeviceCacheStats(user.uid);
      if (!cancelled) {
        setCacheStats(stats);
        setOfflineAlertCount(stats.queuedOfflineAlerts);
        showNotice(`${queued.length} alerta(s) offline sincronizado(s) com a nuvem.`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isNetworkOnline, hasSurveillanceAccess, user, isOwner]);

  // Focus timer countdown effect (all authenticated accounts)
  useEffect(() => {
    if (!isAuthenticated || !focusTimer.isRunning) return;
    const id = setInterval(() => {
      setFocusTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.secondsLeft <= 1) {
          sounds.playSuccess();
          setStatusMessage('Sessão de foco concluída!');
          void sendBrowserNotification(
            'Luci · Sessão de Foco Concluída',
            prev.preset === 'break5'
              ? 'A pausa terminou. Pronto para retomar!'
              : 'Bloco de foco concluído com sucesso.',
            'focus-timer-done'
          );
          return {
            ...prev,
            isRunning: false,
            secondsLeft: 0,
            completedSession: true,
          };
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [isAuthenticated, focusTimer.isRunning]);

  const currentConversation =
    conversations.find((c) => c.id === activeConversationId) ||
    conversations[0] ||
    createEmptyConversation();

  const showNotice = (msg: string) => {
    setStatusMessage(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      setStatusMessage('');
    }, 5000);
  };

  const extractArtifacts = (text: string): ArtifactItem[] => {
    const codeBlockRegex = /```([a-zA-Z0-9_-]+)?\n([\s\S]*?)```/g;
    const artifacts: ArtifactItem[] = [];
    let match;
    let index = 1;

    while ((match = codeBlockRegex.exec(text)) !== null) {
      const language = match[1] || 'plaintext';
      const content = match[2]?.trim();
      if (content && content.length > 40) {
        let title = `Artefato #${index} (${language})`;
        if (language === 'typescript' || language === 'ts') title = `Componente TS #${index}`;
        else if (language === 'html') title = `Página Web #${index}`;
        else if (language === 'json') title = `Dados JSON #${index}`;

        artifacts.push({
          id: uid(`art_${index}`),
          type: language === 'html' || language === 'markdown' ? 'markdown' : 'code',
          title,
          content,
          language,
          createdAt: new Date().toISOString(),
        });
        index++;
      }
    }
    return artifacts;
  };

  const stopSpeaking = () => {
    speechSessionRef.current += 1;
    if (speechTimerRef.current) {
      clearTimeout(speechTimerRef.current);
      speechTimerRef.current = null;
    }
    if (handsFreeTimerRef.current) {
      clearTimeout(handsFreeTimerRef.current);
      handsFreeTimerRef.current = null;
    }
    if (isNativeSpeech()) {
      stopNative();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechBump(0);
    setLuciState((prev) => (prev === 'speaking' ? 'idle' : prev));
  };

  const speakText = (text: string, overrideStyle?: VoiceStyle, autoContinueMic = false) => {
    const useNative = isNativeSpeech();
    if (!useNative && (typeof window === 'undefined' || !('speechSynthesis' in window))) return;
    stopSpeaking();

    const activeSettings = latestSettingsRef.current;
    const style: VoiceStyle = overrideStyle || activeSettings.voiceStyle || 'human';
    const sessionId = speechSessionRef.current;

    const finishSpeaking = () => {
      if (sessionId !== speechSessionRef.current) return;
      setSpeechBump(0);
      setLuciState('idle');
      if (
        autoContinueMic &&
        latestSettingsRef.current.handsFree &&
        activeTabRef.current === 'chat'
      ) {
        handsFreeTimerRef.current = setTimeout(() => {
          if (
            sessionId === speechSessionRef.current &&
            latestSettingsRef.current.handsFree &&
            activeTabRef.current === 'chat'
          ) {
            startListeningRef.current();
          }
        }, 420);
      }
    };

    // Telemóvel (app Android): usa a voz nativa do sistema
    if (useNative) {
      setLuciState('speaking');
      setSpeechBump(0.9);
      speakNative(text, activeSettings.speechRate || 1.0)
        .catch(() => {})
        .finally(() => finishSpeaking());
      return;
    }

    const runSpeech = (voicePool: SpeechSynthesisVoice[]) => {
      if (sessionId !== speechSessionRef.current) return;
      const selectedVoice = pickSpeechVoice(voicePool, style, activeSettings.speechVoice);
      const chunks = buildSpeechChunks(
        text,
        style,
        activeSettings.speechRate || 1.05,
        selectedVoice
      );
      if (chunks.length === 0) return;

      // Queue all chunks back-to-back in browser's native SpeechSynthesis queue
      // so transitions between sentences flow continuously with zero engine restart gaps.
      chunks.forEach((chunk, idx) => {
        const utterance = new SpeechSynthesisUtterance(chunk.text);
        utterance.lang = selectedVoice?.lang || 'pt-PT';
        utterance.rate = chunk.rate;
        utterance.pitch = chunk.pitch;
        utterance.volume = chunk.volume;
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }

        utterance.onstart = () => {
          if (sessionId !== speechSessionRef.current) return;
          setLuciState('speaking');
          setSpeechBump(style === 'human' ? 0.85 : 1);
        };

        utterance.onboundary = () => {
          if (sessionId !== speechSessionRef.current) return;
          setSpeechBump(1);
        };

        utterance.onend = () => {
          if (sessionId !== speechSessionRef.current) return;
          if (idx === chunks.length - 1) {
            finishSpeaking();
          }
        };

        utterance.onerror = () => {
          if (sessionId !== speechSessionRef.current) return;
          if (idx === chunks.length - 1) {
            setSpeechBump(0);
            setLuciState('idle');
          }
        };

        window.speechSynthesis.speak(utterance);
      });
    };

    const voices = window.speechSynthesis.getVoices();
    const voicePool = voices.length > 0 ? voices : availableVoices;

    if (voicePool.length > 0) {
      runSpeech(voicePool);
      return;
    }

    let settled = false;
    const onVoicesReady = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener('voiceschanged', onVoicesReady);
      if (speechTimerRef.current) {
        clearTimeout(speechTimerRef.current);
        speechTimerRef.current = null;
      }
      if (sessionId !== speechSessionRef.current) return;
      const loaded = window.speechSynthesis.getVoices();
      if (loaded.length > 0) {
        setAvailableVoices(loaded);
      }
      runSpeech(loaded);
    };

    window.speechSynthesis.addEventListener('voiceschanged', onVoicesReady);
    speechTimerRef.current = setTimeout(onVoicesReady, 250);
  };

  const startListening = async () => {
    if (isBusy) return;
    stopSpeaking();
    if (Capacitor.isNativePlatform()) {
      try {
        const { available } = await NativeSpeech.available();
        if (!available) {
          showNotice('Reconhecimento de voz indisponível neste telemóvel.');
          return;
        }

        let perm = await NativeSpeech.checkPermissions();
        if (perm.speechRecognition !== 'granted') {
          perm = await NativeSpeech.requestPermissions();
        }
        if (perm.speechRecognition !== 'granted') {
          showNotice('Permite o microfone nas definições da app.');
          return;
        }

        await NativeSpeech.removeAllListeners();

        let lastText = '';
        let sent = false;

        await NativeSpeech.addListener('partialResults', (d: any) => {
          const t = d?.matches?.[0] ?? '';
          if (t) {
            lastText = t;
            setInput(t);
          }
        });

        await NativeSpeech.addListener('listeningState', (s: any) => {
          if (s?.status === 'stopped' && !sent) {
            sent = true;
            stopListening();
            if (lastText.trim()) sendMessage(lastText, true);
          }
        });

        setIsListening(true);
        setLuciState('listening');
        sounds.playMicStart();

        const pulseLevel = () => {
          setAudioLevel(0.3 + 0.3 * Math.sin(Date.now() / 140));
          animFrameRef.current = requestAnimationFrame(pulseLevel);
        };
        animFrameRef.current = requestAnimationFrame(pulseLevel);

        await NativeSpeech.start({
          language: 'pt-PT',
          maxResults: 1,
          partialResults: true,
          popup: false,
        });
      } catch (err) {
        console.error(err);
        showNotice('Não foi possível ligar o microfone.');
        stopListening();
      }
      return;
    }
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showNotice('Reconhecimento de voz indisponível neste navegador.');
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = 'pt-PT';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onstart = () => {
        setIsListening(true);
        setLuciState('listening');
        sounds.playMicStart();
      };

      recognition.onresult = (e: any) => {
        let transcript = '';
        for (let i = 0; i < e.results.length; i++) {
          transcript += e.results[i][0].transcript;
        }
        setInput(transcript);

        if (e.results[e.results.length - 1].isFinal) {
          stopListening();
          if (transcript.trim()) {
            sendMessage(transcript, true);
          }
        }
      };

      recognition.onerror = (e: any) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          showNotice('Permissão do microfone bloqueada no navegador.');
        }
        stopListening();
      };

      recognition.onend = () => {
        if (isListening) stopListening();
      };

      recognition.start();

      try {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
          navigator.mediaDevices
            .getUserMedia({ audio: true })
            .then((stream) => {
              micStreamRef.current = stream;
              const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
              if (!AudioCtx) return;
              const audioCtx = new AudioCtx();
              audioCtxRef.current = audioCtx;
              const source = audioCtx.createMediaStreamSource(stream);
              const analyser = audioCtx.createAnalyser();
              analyser.fftSize = 256;
              analyserRef.current = analyser;
              source.connect(analyser);

              const dataArray = new Uint8Array(analyser.frequencyBinCount);
              const updateLevel = () => {
                if (!analyserRef.current) return;
                analyserRef.current.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
                const avg = sum / dataArray.length / 255;
                setAudioLevel(Math.min(1, avg * 3.5));
                animFrameRef.current = requestAnimationFrame(updateLevel);
              };
              animFrameRef.current = requestAnimationFrame(updateLevel);
            })
            .catch(() => {
              const pulseLevel = () => {
                setAudioLevel(0.3 + 0.3 * Math.sin(Date.now() / 140));
                animFrameRef.current = requestAnimationFrame(pulseLevel);
              };
              animFrameRef.current = requestAnimationFrame(pulseLevel);
            });
        }
      } catch {}
    } catch {
      showNotice('Verifica as permissões do microfone no navegador.');
      stopListening();
    }
  };

  const stopListening = () => {
    setIsListening(false);
    setAudioLevel(0);
    sounds.playMicStop();
        if (Capacitor.isNativePlatform()) {
      NativeSpeech.stop().catch(() => {});
      NativeSpeech.removeAllListeners().catch(() => {});
    }

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
        recognitionRef.current.abort();
      } catch {}
      recognitionRef.current = null;
    }

    if (micStreamRef.current) {
      try {
        micStreamRef.current.getTracks().forEach((tr) => {
          tr.stop();
          tr.enabled = false;
        });
      } catch {}
      micStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close().catch(() => {});
      } catch {}
      audioCtxRef.current = null;
      analyserRef.current = null;
    }

    setLuciState('idle');
  };

  startListeningRef.current = startListening;

  const toggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  // Smart Home & Surveillance Action Execution (Owner & Vigilância Pro, online + offline cache fallback)
  const handleExecuteSmartAction = async (
    device: SmartDevice,
    action: string,
    value?: number
  ) => {
    if (!user || !hasSurveillanceAccess) return;
    const nowIso = new Date().toISOString();

    if (!isNetworkOnline) {
      let offlineStatus = device.status;
      const extra: Partial<SmartDevice> = {};
      const actLower = action.toLowerCase();
      if (device.type === 'door') {
        offlineStatus = actLower.includes('destrancar') || actLower.includes('abrir') ? 'unlocked' : 'locked';
      } else if (device.type === 'alarm') {
        offlineStatus = actLower.includes('desarm') ? 'disarmed' : 'armed';
      } else if (device.type === 'camera') {
        offlineStatus = actLower.includes('grav') ? 'recording' : actLower.includes('deslig') ? 'offline' : 'online';
      } else {
        offlineStatus = actLower.includes('deslig') ? 'off' : 'on';
        if (typeof value === 'number' && device.type === 'climate') extra.temperature = value;
        if (typeof value === 'number' && device.type === 'light') extra.brightness = value;
      }

      const updatedLocal: SmartDevice = {
        ...device,
        ...extra,
        status: offlineStatus,
        lastActionBy: 'owner',
        updatedAt: nowIso,
      };
      setSmartDevices((prev) => {
        const next = prev.map((d) => (d.id === device.id ? updatedLocal : d));
        writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
        return next;
      });
      const offlineLog: HomeActionLog = {
        id: `off_${uid('log')}`,
        deviceId: device.id,
        deviceName: device.name,
        action: `${action} (Offline)`,
        actor: 'owner',
        status: 'success',
        detail: `Alteração guardada em cache local para ${offlineStatus}.`,
        createdAt: nowIso,
      };
      setHomeLogs((prev) => {
        const nextLogs = [offlineLog, ...prev];
        writeDeviceCachePatch(user.uid, { homeLogs: nextLogs }).catch(() => {});
        return nextLogs;
      });
      await queueOfflineSurveillanceAlert(user.uid, offlineLog);
      const stats = await getDeviceCacheStats(user.uid);
      setCacheStats(stats);
      setOfflineAlertCount(stats.queuedOfflineAlerts);
      showNotice(`${device.name}: guardado em cache offline (${offlineStatus}).`);
      return;
    }

    let token = await getCurrentIdToken();
    if (!token) {
      showNotice('Sessão expirada. Inicia sessão novamente.');
      return;
    }

    const buildHeaders = (tok: string): Record<string, string> => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tok}`,
      ...(planTokenRef.current ? { 'X-Luci-Plan-Token': planTokenRef.current } : {}),
      ...(otpTokenRef.current ? { 'X-Luci-Otp-Token': otpTokenRef.current } : {}),
    });

    try {
      let res = await fetch(API_BASE + '/api/smart-home/execute', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(token),
        body: JSON.stringify({ device, action, value }),
      });
      if (res.status === 401) {
        token = await getCurrentIdToken(true);
        if (token) {
          res = await fetch(API_BASE + '/api/smart-home/execute', {
            method: 'POST',
            credentials: 'include',
            headers: buildHeaders(token),
            body: JSON.stringify({ device, action, value }),
          });
        }
      }

      const data = await res.json();
      if (!res.ok) {
        const logErr: HomeActionLog = {
          id: uid('log'),
          deviceId: device.id,
          deviceName: device.name,
          action,
          actor: 'owner',
          status: res.status === 403 ? 'blocked' : 'error',
          detail: data.error || 'Falha ao executar comando.',
          createdAt: new Date().toISOString(),
        };
        setHomeLogs((prev) => [logErr, ...prev]);
        appendHomeActionLogToCloud(user.uid, logErr, isOwner).catch(() => {});
        showNotice(data.error || 'Erro ao executar comando.');
        return;
      }

      const updatedDevice: SmartDevice = {
        ...device,
        status: data.newStatus,
        ...(typeof data.extraFields?.temperature === 'number'
          ? { temperature: data.extraFields.temperature }
          : {}),
        ...(typeof data.extraFields?.brightness === 'number'
          ? { brightness: data.extraFields.brightness }
          : {}),
        lastActionBy: 'owner',
        updatedAt: nowIso,
      };

      setSmartDevices((prev) => {
        const next = prev.map((d) => (d.id === device.id ? updatedDevice : d));
        writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
        return next;
      });
      saveSmartDeviceToCloud(user.uid, updatedDevice, isOwner).catch(() => {});

      const logOk: HomeActionLog = {
        id: uid('log'),
        deviceId: device.id,
        deviceName: device.name,
        action: data.actionLabel || action,
        actor: 'owner',
        status: 'success',
        detail: data.webhook?.detail || `Estado alterado para ${data.newStatus}.`,
        createdAt: nowIso,
      };
      setHomeLogs((prev) => {
        const nextLogs = [logOk, ...prev];
        writeDeviceCachePatch(user.uid, { homeLogs: nextLogs }).catch(() => {});
        return nextLogs;
      });
      appendHomeActionLogToCloud(user.uid, logOk, isOwner).catch(() => {});
      sounds.playSuccess();
      showNotice(`${device.name}: ${data.actionLabel || data.newStatus}`);
    } catch {
      showNotice('Erro de ligação ao executar comando na casa.');
    }
  };

  const handleRunRoutine = async (
    routineId: 'sair_de_casa' | 'boa_noite' | 'cheguei_a_casa' | 'modo_trabalho'
  ) => {
    if (!user || !hasSurveillanceAccess) return;
    let token = await getCurrentIdToken();
    if (!token) {
      showNotice('Sessão expirada. Inicia sessão novamente.');
      return;
    }

    const buildHeaders = (tok: string): Record<string, string> => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tok}`,
      ...(planTokenRef.current ? { 'X-Luci-Plan-Token': planTokenRef.current } : {}),
      ...(otpTokenRef.current ? { 'X-Luci-Otp-Token': otpTokenRef.current } : {}),
    });

    try {
      const payload = JSON.stringify({
        routine: routineId,
        devices: smartDevices,
        notes: notes.slice(0, 80),
        timezone: settings.timezone,
      });
      let res = await fetch(API_BASE + '/api/smart-home/routine', {
        method: 'POST',
        credentials: 'include',
        headers: buildHeaders(token),
        body: payload,
      });
      if (res.status === 401) {
        token = await getCurrentIdToken(true);
        if (token) {
          res = await fetch(API_BASE + '/api/smart-home/routine', {
            method: 'POST',
            credentials: 'include',
            headers: buildHeaders(token),
            body: payload,
          });
        }
      }

      const data = await res.json();
      if (!res.ok) {
        showNotice(data.error || 'Erro ao executar rotina.');
        return;
      }

      const actionsList: any[] = Array.isArray(data.actions) ? data.actions : [];
      const nowIso = new Date().toISOString();
      const actionMap = new Map(actionsList.map((a) => [String(a.deviceId), a]));

      setSmartDevices((prev) => {
        const next = prev.map((d) => {
          const act = actionMap.get(d.id);
          if (!act) return d;
          const updated: SmartDevice = {
            ...d,
            status: act.newStatus,
            ...(typeof act.extraFields?.temperature === 'number'
              ? { temperature: act.extraFields.temperature }
              : {}),
            ...(typeof act.extraFields?.brightness === 'number'
              ? { brightness: act.extraFields.brightness }
              : {}),
            lastActionBy: 'owner',
            updatedAt: nowIso,
          };
          saveSmartDeviceToCloud(user.uid, updated, isOwner).catch(() => {});
          return updated;
        });
        writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
        return next;
      });

      const newLogs: HomeActionLog[] = actionsList.map((act) => ({
        id: uid('log'),
        deviceId: String(act.deviceId),
        deviceName: String(act.deviceName || 'Dispositivo'),
        action: `${data.tituloRotina || routineId}: ${act.actionLabel}`,
        actor: 'owner',
        status: 'success',
        detail: act.webhook?.detail || `Estado alterado para ${act.newStatus}.`,
        createdAt: nowIso,
      }));
      if (newLogs.length > 0) {
        setHomeLogs((prev) => [...newLogs, ...prev]);
        newLogs.forEach((l) => appendHomeActionLogToCloud(user.uid, l, isOwner).catch(() => {}));
      }

      sounds.playSuccess();
      showNotice(`${data.tituloRotina || 'Rotina'} concluída (${actionsList.length} dispositivos).`);
    } catch {
      showNotice('Erro de ligação ao executar rotina.');
    }
  };

  const handleSaveSmartDevice = (device: SmartDevice) => {
    if (!user || !hasSurveillanceAccess) return;
    setSmartDevices((prev) => {
      const exists = prev.some((d) => d.id === device.id);
      const next = exists ? prev.map((d) => (d.id === device.id ? device : d)) : [...prev, device];
      writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
      return next;
    });
    saveSmartDeviceToCloud(user.uid, device, isOwner).catch(() => {});
    sounds.playSuccess();
    showNotice(`Dispositivo "${device.name}" guardado.`);
  };

  const handleDeleteSmartDevice = (deviceId: string) => {
    if (!user || !hasSurveillanceAccess) return;
    setSmartDevices((prev) => {
      const next = prev.filter((d) => d.id !== deviceId);
      writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
      return next;
    });
    deleteSmartDeviceFromCloud(user.uid, deviceId, isOwner).catch(() => {});
    showNotice('Dispositivo removido.');
  };

  const handleToggleCameraMotion = async (cam: SmartDevice) => {
    if (!user || !hasSurveillanceAccess) return;
    const nextMotion = !Boolean(cam.motionDetected);
    const nowIso = new Date().toISOString();
    const updated: SmartDevice = {
      ...cam,
      motionDetected: nextMotion,
      lastActionBy: 'luci',
      updatedAt: nowIso,
    };
    setSmartDevices((prev) => {
      const next = prev.map((d) => (d.id === cam.id ? updated : d));
      writeDeviceCachePatch(user.uid, { smartDevices: next }).catch(() => {});
      return next;
    });

    if (isNetworkOnline) {
      saveSmartDeviceToCloud(user.uid, updated, isOwner).catch(() => {});
      const entry: HomeActionLog = {
        id: uid('log'),
        deviceId: cam.id,
        deviceName: cam.name,
        action: nextMotion ? 'Movimento Detetado' : 'Movimento Limpo',
        actor: 'luci',
        status: 'success',
        detail: nextMotion
          ? `Sensor de movimento ativado em ${cam.room}.`
          : `Alerta de movimento resolvido em ${cam.room}.`,
        createdAt: nowIso,
      };
      setHomeLogs((prev) => [entry, ...prev]);
      appendHomeActionLogToCloud(user.uid, entry, isOwner).catch(() => {});
    }
  };

  const handleTriggerTestSurveillanceAlert = async () => {
    if (!user || !hasSurveillanceAccess) return;
    let perm = getNotificationPermission();
    if (perm === 'default') {
      perm = await requestNotificationPermission();
    }

    const modeLabel = isNetworkOnline ? 'Online' : 'Offline';
    const title = `Luci Vigilância · Alerta (${modeLabel})`;
    const body = isNetworkOnline
      ? 'Teste de notificação em tempo real ativo neste dispositivo.'
      : 'Alerta gerado sem internet — guardado em cache local e pronto para sincronizar.';

    await sendBrowserNotification(title, body, `surveillance-test-${Date.now()}`, {
      url: '/?tab=smarthome',
      requireInteraction: true,
    });

    const entry: HomeActionLog = {
      id: isNetworkOnline ? uid('log') : `off_${uid('log')}`,
      deviceId: smartDevices[0]?.id || 'dev_vigilancia',
      deviceName: smartDevices[0]?.name || 'Vigilância Luci',
      action: `Teste de Alerta (${modeLabel})`,
      actor: 'luci',
      status: 'success',
      detail: body,
      createdAt: new Date().toISOString(),
    };

    setHomeLogs((prev) => {
      const nextLogs = [entry, ...prev];
      writeDeviceCachePatch(user.uid, { homeLogs: nextLogs }).catch(() => {});
      return nextLogs;
    });

    if (isNetworkOnline) {
      appendHomeActionLogToCloud(user.uid, entry, isOwner).catch(() => {});
    } else {
      await queueOfflineSurveillanceAlert(user.uid, entry);
      const stats = await getDeviceCacheStats(user.uid);
      setCacheStats(stats);
      setOfflineAlertCount(stats.queuedOfflineAlerts);
    }

    sounds.playSuccess();
    showNotice(
      perm === 'granted'
        ? `Alerta ${modeLabel.toLowerCase()} enviado.`
        : 'Alerta registado. Ativa as notificações do navegador em Definições.'
    );
  };

  // Offline mathematical/time fallback ONLY when network/server is truly unreachable
  const offlineFallback = (text: string) => {
    const clean = text.trim();
    const mathMatch = clean.match(/^(?:quanto\s+[eé]\s+)?([\d\s.,+\-*\/()]+)\??$/i);
    if (mathMatch && /[+\-*\/]/.test(mathMatch[1])) {
      const res = safeEvaluateMath(mathMatch[1]);
      if (res !== null) {
        return `O resultado de ${mathMatch[1].trim()} é ${Number(res).toLocaleString('pt-PT')}.`;
      }
    }
    return 'Não foi possível contactar o servidor neste momento. Verifica a ligação e tenta novamente.';
  };

  const sendMessage = async (
    rawText?: string,
    viaVoice = false,
    attachments?: FileAttachment[]
  ) => {
    const text = (rawText ?? input).trim();
    const hasAttachments = attachments && attachments.length > 0;
    if ((!text && !hasAttachments) || isBusy) return;

    setInput('');
    setIsBusy(true);
    setLuciState('thinking');

    const userMsg: Message = {
      id: uid('m_u'),
      role: 'user',
      content: text || (hasAttachments ? 'Ficheiros anexados para análise.' : ''),
      timestamp: new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
      attachments: attachments && attachments.length > 0 ? attachments : undefined,
    };

    const updatedMessages = [...currentConversation.messages, userMsg];

    let newTitle = currentConversation.title;
    if (currentConversation.messages.length === 0) {
      const summaryText = text || attachments?.[0]?.name || 'Nova Conversa';
      newTitle = summaryText.length > 28 ? summaryText.slice(0, 28) + '...' : summaryText;
    }

    setConversations((prev) =>
      prev.map((c) =>
        c.id === currentConversation.id
          ? { ...c, title: newTitle, updatedAt: new Date().toISOString(), messages: updatedMessages }
          : c
      )
    );

    let reply = '';
    let traces: TraceItem[] = [];
    let sources: WebSource[] = [];
    let webSearchQueries: string[] = [];
    const assistantId = uid('m_l');
    let aborted = false;

    try {
      const recentStartIdx = Math.max(0, updatedMessages.length - 2);
      const payloadMessages = updatedMessages.map((m, idx) => {
        if (idx >= recentStartIdx || !m.attachments || m.attachments.length === 0) {
          return {
            role: m.role,
            content: m.content,
            attachments: m.attachments,
          };
        }
        const attNames = m.attachments.map((a) => a.name).join(', ');
        return {
          role: m.role,
          content: `${m.content}\n[Anexos anteriores omitidos: ${attNames}]`,
        };
      });

      const idToken = user ? await getCurrentIdToken() : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      if (planTokenRef.current) {
        headers['X-Luci-Plan-Token'] = planTokenRef.current;
      }
      if (otpTokenRef.current) {
        headers['X-Luci-Otp-Token'] = otpTokenRef.current;
      }
      if (isOwner) {
        const wsToken = getWorkspaceAccessToken();
        if (wsToken) {
          headers['X-Google-Access-Token'] = wsToken;
        }
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const requestBody = {
        messages: payloadMessages,
        ...(isAuthenticated
          ? {
              userMemories: memories,
              userNotes: notes.slice(0, 80),
              ...(hasSurveillanceAccess ? { smartDevices } : {}),
              systemTone: settings.tone,
              userName: settings.userName || user?.displayName || (isOwner ? 'Luciano' : 'Utilizador'),
              timezone: settings.timezone,
            }
          : {}),
      };

      const response = await fetch(API_BASE + '/api/chat', {
        method: 'POST',
        credentials: 'include',
        headers,
        signal: controller.signal,
        body: JSON.stringify({ ...requestBody, stream: true }),
      });

      let data: any;
      let responseOk = response.ok;
      const contentType = response.headers.get('content-type') || '';

      if (response.ok && contentType.includes('text/event-stream') && response.body) {
        // ----- Resposta em streaming: a mensagem da Luci cresce à medida que chega -----
        const assistantTime = new Date().toLocaleTimeString('pt-PT', {
          hour: '2-digit',
          minute: '2-digit',
        });
        let streamedText = '';
        let flushTimer: ReturnType<typeof setTimeout> | null = null;

        const flushStreamed = () => {
          flushTimer = null;
          const content = streamedText;
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== currentConversation.id) return c;
              const exists = c.messages.some((m) => m.id === assistantId);
              if (!content && !exists) return c;
              const msgs = exists
                ? c.messages.map((m) => (m.id === assistantId ? { ...m, content } : m))
                : [
                    ...c.messages,
                    {
                      id: assistantId,
                      role: 'luci' as const,
                      content,
                      timestamp: assistantTime,
                    },
                  ];
              return { ...c, messages: msgs };
            })
          );
        };
        const scheduleFlush = () => {
          if (!flushTimer) flushTimer = setTimeout(flushStreamed, 60);
        };

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let doneEvent: any = null;
        let errorEvent: string | null = null;

        const handleBlock = (block: string) => {
          const line = block.split('\n').find((l) => l.startsWith('data:'));
          if (!line) return;
          let evt: any;
          try {
            evt = JSON.parse(line.slice(5).trim());
          } catch {
            return;
          }
          if (evt.type === 'delta' && typeof evt.text === 'string') {
            streamedText += evt.text;
            scheduleFlush();
          } else if (evt.type === 'reset') {
            streamedText = '';
            scheduleFlush();
          } else if (evt.type === 'status' && typeof evt.text === 'string') {
            setStatusMessage(evt.text);
          } else if (evt.type === 'done') {
            doneEvent = evt;
          } else if (evt.type === 'error') {
            errorEvent = String(evt.error || 'Falha ao processar o pedido.');
          }
        };

        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let sep: number;
            while ((sep = buffer.indexOf('\n\n')) !== -1) {
              handleBlock(buffer.slice(0, sep));
              buffer = buffer.slice(sep + 2);
            }
          }
          if (buffer.trim()) handleBlock(buffer);
        } finally {
          if (flushTimer) clearTimeout(flushTimer);
          setStatusMessage('');
        }

        if (doneEvent) {
          data = doneEvent;
        } else if (errorEvent) {
          data = { error: errorEvent };
          responseOk = false;
        } else if (streamedText.trim()) {
          // Ligação cortada a meio: mantém o que já chegou
          data = { reply: streamedText };
        } else {
          throw new Error('Stream terminou sem resposta');
        }
      } else {
        data = await response.json();
      }

      if (!responseOk) {
        reply =
          data?.error ||
          'Ocorreu uma falha temporária ao processar o teu pedido. Tenta novamente em instantes.';
      } else {
        reply = data.reply;
        traces = Array.isArray(data.traces) ? data.traces : [];
        sources = Array.isArray(data.sources) ? data.sources : [];
        webSearchQueries = Array.isArray(data.webSearchQueries) ? data.webSearchQueries : [];

        // Apply verified user tool mutations cleanly to React + Firestore
        if (isAuthenticated && user) {
          for (const tr of traces) {
            if (tr.skill === 'guardar_nota' && tr.data?.nota) {
              const incomingNota: NoteItem = {
                ...tr.data.nota,
                id: tr.data.nota.id || uid('n'),
              };
              setNotes((prev) =>
                prev.some((n) => n.id === incomingNota.id) ? prev : [incomingNota, ...prev]
              );
              saveNoteToCloud(user.uid, incomingNota).catch(() => {});
              sounds.playSuccess();
            } else if (tr.skill === 'concluir_tarefa' && !tr.err && tr.data?.nota?.id) {
              const updatedNota: NoteItem = { ...tr.data.nota };
              const nextOcc: NoteItem | undefined = tr.data.proximaOcorrencia
                ? {
                    ...tr.data.proximaOcorrencia,
                    id: tr.data.proximaOcorrencia.id || uid('n'),
                  }
                : undefined;
              setNotes((prev) => {
                const mapped = prev.map((n) => (n.id === updatedNota.id ? updatedNota : n));
                if (nextOcc && !mapped.some((n) => n.id === nextOcc.id)) {
                  return [nextOcc, ...mapped];
                }
                return mapped;
              });
              saveNoteToCloud(user.uid, updatedNota).catch(() => {});
              if (nextOcc) saveNoteToCloud(user.uid, nextOcc).catch(() => {});
              sounds.playSuccess();
            } else if (tr.skill === 'atualizar_nota' && !tr.err && tr.data?.nota?.id) {
              const updatedNota: NoteItem = { ...tr.data.nota };
              setNotes((prev) => prev.map((n) => (n.id === updatedNota.id ? updatedNota : n)));
              saveNoteToCloud(user.uid, updatedNota).catch(() => {});
              sounds.playSuccess();
            } else if (tr.skill === 'apagar_nota' && !tr.err && tr.data?.notaId) {
              const deletedId = String(tr.data.notaId);
              setNotes((prev) => prev.filter((n) => n.id !== deletedId));
              deleteNoteFromCloud(user.uid, deletedId).catch(() => {});
              sounds.playSuccess();
            } else if (tr.skill === 'guardar_memoria' && tr.data?.memoria) {
              const incomingMem: MemoryEntry = {
                ...tr.data.memoria,
                id: tr.data.memoria.id || uid('m'),
              };
              let persistedMem = incomingMem;
              setMemories((prev) => {
                const existingIdx = prev.findIndex(
                  (m) =>
                    m.id === incomingMem.id ||
                    m.key.toLowerCase() === String(incomingMem.key || '').toLowerCase()
                );
                if (existingIdx >= 0) {
                  persistedMem = { ...incomingMem, id: prev[existingIdx].id };
                  return prev.map((m, i) => (i === existingIdx ? persistedMem : m));
                }
                return [incomingMem, ...prev];
              });
              saveMemoryToCloud(user.uid, persistedMem).catch(() => {});
              sounds.playSuccess();
            } else if (
              hasSurveillanceAccess &&
              tr.skill === 'controlar_dispositivo' &&
              !tr.err &&
              tr.data?.deviceId
            ) {
              const nowIso = new Date().toISOString();
              setSmartDevices((prev) =>
                prev.map((d) => {
                  if (d.id !== tr.data.deviceId) return d;
                  const updated: SmartDevice = {
                    ...d,
                    status: tr.data.newStatus,
                    ...(typeof tr.data.extraFields?.temperature === 'number'
                      ? { temperature: tr.data.extraFields.temperature }
                      : {}),
                    ...(typeof tr.data.extraFields?.brightness === 'number'
                      ? { brightness: tr.data.extraFields.brightness }
                      : {}),
                    lastActionBy: 'luci',
                    updatedAt: nowIso,
                  };
                  saveSmartDeviceToCloud(user.uid, updated, isOwner).catch(() => {});
                  return updated;
                })
              );

              const logItem: HomeActionLog = {
                id: uid('log'),
                deviceId: String(tr.data.deviceId),
                deviceName: String(tr.data.deviceName || 'Dispositivo'),
                action: String(tr.data.actionLabel || 'Comando via Luci'),
                actor: 'luci',
                status: 'success',
                detail: tr.data.webhook?.detail || `Estado alterado para ${tr.data.newStatus}.`,
                createdAt: nowIso,
              };
              setHomeLogs((prev) => [logItem, ...prev]);
              appendHomeActionLogToCloud(user.uid, logItem, isOwner).catch(() => {});
              sounds.playSuccess();
            } else if (
              hasSurveillanceAccess &&
              tr.skill === 'executar_rotina' &&
              !tr.err &&
              Array.isArray(tr.data?.actions)
            ) {
              const nowIso = new Date().toISOString();
              const actionsList: any[] = tr.data.actions;
              const actionMap = new Map(actionsList.map((a) => [String(a.deviceId), a]));

              setSmartDevices((prev) =>
                prev.map((d) => {
                  const act = actionMap.get(d.id);
                  if (!act) return d;
                  const updated: SmartDevice = {
                    ...d,
                    status: act.newStatus,
                    ...(typeof act.extraFields?.temperature === 'number'
                      ? { temperature: act.extraFields.temperature }
                      : {}),
                    ...(typeof act.extraFields?.brightness === 'number'
                      ? { brightness: act.extraFields.brightness }
                      : {}),
                    lastActionBy: 'luci',
                    updatedAt: nowIso,
                  };
                  saveSmartDeviceToCloud(user.uid, updated, isOwner).catch(() => {});
                  return updated;
                })
              );

              const routineLogs: HomeActionLog[] = actionsList.map((act) => ({
                id: uid('log'),
                deviceId: String(act.deviceId),
                deviceName: String(act.deviceName || 'Dispositivo'),
                action: `${tr.data.tituloRotina || 'Rotina Luci'}: ${act.actionLabel}`,
                actor: 'luci',
                status: 'success',
                detail: act.webhook?.detail || `Estado alterado para ${act.newStatus}.`,
                createdAt: nowIso,
              }));
              if (routineLogs.length > 0) {
                setHomeLogs((prev) => [...routineLogs, ...prev]);
                routineLogs.forEach((l) =>
                  appendHomeActionLogToCloud(user.uid, l, isOwner).catch(() => {})
                );
              }
              sounds.playSuccess();
            } else if (
              hasSurveillanceAccess &&
              tr.skill === 'aceder_camera' &&
              !tr.err &&
              tr.data?.deviceId
            ) {
              const nowIso = new Date().toISOString();
              const logCam: HomeActionLog = {
                id: uid('log'),
                deviceId: String(tr.data.deviceId),
                deviceName: String(tr.data.deviceName || 'Câmara'),
                action: 'Inspeção de câmara',
                actor: 'luci',
                status: 'success',
                detail: `Câmara verificada (${tr.data.cameraStatus}).`,
                createdAt: nowIso,
              };
              setHomeLogs((prev) => [logCam, ...prev]);
              appendHomeActionLogToCloud(user.uid, logCam, isOwner).catch(() => {});
            }
          }
        }
      }

      sounds.playMessageReceived();
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        aborted = true;
      } else {
        reply = offlineFallback(text || 'ajuda');
      }
    } finally {
      abortRef.current = null;
    }

    if (aborted) {
      setIsBusy(false);
      setLuciState('idle');
      return;
    }

    const artifacts = extractArtifacts(reply);
    const pendingActions: PendingActionItem[] = isAuthenticated
      ? traces
          .filter((tr) => !tr.err && tr.data?.requiresConfirmation && tr.data?.pendingAction)
          .map((tr) => tr.data.pendingAction as PendingActionItem)
      : [];

    const assistantMsg: Message = {
      id: assistantId,
      role: 'luci',
      content: reply,
      timestamp: new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
      traces,
      artifacts,
      ...(sources.length > 0 ? { sources } : {}),
      ...(webSearchQueries.length > 0 ? { webSearchQueries } : {}),
      ...(pendingActions.length > 0 ? { pendingActions } : {}),
    };

    const nextConv: Conversation = {
      ...currentConversation,
      title: newTitle,
      updatedAt: new Date().toISOString(),
      messages: [...updatedMessages, assistantMsg],
    };

    setConversations((prev) =>
      prev.map((c) => (c.id === currentConversation.id ? nextConv : c))
    );

    if (user) {
      saveConversationToCloud(user.uid, nextConv).catch(() => {});
    }

    setIsBusy(false);
    setLuciState('idle');

    if (viaVoice || settings.autoSpeak) {
      speakText(reply, undefined, viaVoice && latestSettingsRef.current.handsFree);
    }
  };

  const handleGenerateImage = async (prompt: string, style = 'photorealistic') => {
    if (!prompt.trim() || isBusy) return;

    setIsBusy(true);
    setLuciState('thinking');
    sounds.playSend();

    const styleLabels: Record<string, string> = {
      photorealistic: 'Fotorrealista 8K',
      cinematic: 'Cinemático 35mm',
      portrait: 'Retrato de Estúdio',
      cyberpunk: 'Cyberpunk Realista',
      architecture: 'Arquitetura',
    };

    const styleLabel = styleLabels[style] || 'Fotorrealista';

    const userMsg: Message = {
      id: uid('m_u'),
      role: 'user',
      content: `Gera uma imagem [${styleLabel}]: "${prompt.trim()}"`,
      timestamp: new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
    };

    const updatedMessages = [...currentConversation.messages, userMsg];

    setConversations((prev) =>
      prev.map((c) =>
        c.id === currentConversation.id
          ? { ...c, updatedAt: new Date().toISOString(), messages: updatedMessages }
          : c
      )
    );

    try {
      const imgToken = user ? await getCurrentIdToken() : null;
      const imgHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (imgToken) imgHeaders.Authorization = `Bearer ${imgToken}`;
      const res = await fetch(API_BASE + '/api/generate-image', {
        method: 'POST',
        credentials: 'include',
        headers: imgHeaders,
        body: JSON.stringify({ prompt: prompt.trim(), style }),
      });

      const data = await res.json();

      const luciMsg: Message = {
        id: uid('m_l'),
        role: 'luci',
        content: `Imagem gerada para: "${prompt.trim()}".`,
        timestamp: new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
        generatedImage: data.imageUrl,
      };

      const nextConv: Conversation = {
        ...currentConversation,
        updatedAt: new Date().toISOString(),
        messages: [...updatedMessages, luciMsg],
      };

      setConversations((prev) =>
        prev.map((c) => (c.id === currentConversation.id ? nextConv : c))
      );

      if (user) {
        saveConversationToCloud(user.uid, nextConv).catch(() => {});
      }

      sounds.playSuccess();
    } catch {
      const fallbackMsg: Message = {
        id: uid('m_l'),
        role: 'luci',
        content: 'Não foi possível gerar a imagem neste momento.',
        timestamp: new Date().toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' }),
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === currentConversation.id
            ? { ...c, updatedAt: new Date().toISOString(), messages: [...updatedMessages, fallbackMsg] }
            : c
        )
      );
    } finally {
      setIsBusy(false);
      setLuciState('idle');
    }
  };

  const handleNewConversation = () => {
    const newConv = createEmptyConversation();
    setConversations((prev) => [newConv, ...prev]);
    setActiveConversationId(newConv.id);
  };

  const handleDeleteConversation = (id: string) => {
    if (user) {
      deleteConversationFromCloud(user.uid, id).catch(() => {});
    }
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (user) {
        writeDeviceCachePatch(user.uid, {
          conversations: remaining.filter((c) => c.messages.length > 0),
        }).catch(() => {});
      }
      if (remaining.length === 0) {
        const fresh = createEmptyConversation();
        setActiveConversationId(fresh.id);
        return [fresh];
      }
      if (activeConversationId === id) {
        setActiveConversationId(remaining[0].id);
      }
      return remaining;
    });
  };

  const handleRenameConversation = (id: string, newTitle: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const updated = { ...c, title: newTitle, updatedAt: new Date().toISOString() };
        if (user && updated.messages.length > 0) {
          saveConversationToCloud(user.uid, updated).catch(() => {});
        }
        return updated;
      })
    );
  };

  const handleTogglePin = (id: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const updated = { ...c, pinned: !c.pinned, updatedAt: new Date().toISOString() };
        if (user && updated.messages.length > 0) {
          saveConversationToCloud(user.uid, updated).catch(() => {});
        }
        return updated;
      })
    );
  };

  const handleClearChat = () => {
    stopSpeaking();
    stopListening();
    abortRef.current?.abort();
    if (user && currentConversation.messages.length > 0) {
      const cleared = { ...currentConversation, messages: [], updatedAt: new Date().toISOString() };
      saveConversationToCloud(user.uid, cleared).catch(() => {});
    }
    setConversations((prev) =>
      prev.map((c) => (c.id === currentConversation.id ? { ...c, messages: [] } : c))
    );
    showNotice('Chat limpo.');
  };

  // Account Memory Handlers (isolated per verified user)
  const handleAddMemory = (entry: Omit<MemoryEntry, 'id' | 'updatedAt'>) => {
    if (!isAuthenticated || !user) return;
    const mem: MemoryEntry = {
      ...entry,
      id: uid('m'),
      updatedAt: new Date().toISOString(),
    };
    setMemories((prev) => [mem, ...prev]);
    saveMemoryToCloud(user.uid, mem).catch(() => {});
    sounds.playSuccess();
    showNotice(`Memória "${mem.key}" adicionada.`);
  };

  const handleUpdateMemory = (id: string, entry: Partial<MemoryEntry>) => {
    if (!isAuthenticated || !user) return;
    setMemories((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const updated = { ...m, ...entry, updatedAt: new Date().toISOString() };
        saveMemoryToCloud(user.uid, updated).catch(() => {});
        return updated;
      })
    );
    showNotice('Memória atualizada.');
  };

  const handleDeleteMemory = (id: string) => {
    if (!isAuthenticated || !user) return;
    deleteMemoryFromCloud(user.uid, id).catch(() => {});
    setMemories((prev) => prev.filter((m) => m.id !== id));
    showNotice('Memória removida.');
  };

  // Account Notes Handlers (isolated per verified user)
  const handleAddNote = (note: Omit<NoteItem, 'id' | 'createdAt'>) => {
    if (!isAuthenticated || !user) return;
    const item: NoteItem = {
      ...note,
      id: uid('n'),
      createdAt: new Date().toISOString(),
    };
    setNotes((prev) => [item, ...prev]);
    saveNoteToCloud(user.uid, item).catch(() => {});
    sounds.playSuccess();
    showNotice(`Nota "${item.title}" guardada.`);
  };

  const handleToggleCompleteNote = (id: string) => {
    if (!isAuthenticated || !user) return;
    const target = notes.find((n) => n.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    const updated: NoteItem = { ...target, completed: nextCompleted };

    let nextOccurrence: NoteItem | null = null;
    if (nextCompleted && target.recurrence && target.recurrence !== 'none') {
      const base =
        target.dueAt && !Number.isNaN(Date.parse(target.dueAt))
          ? new Date(target.dueAt)
          : new Date();
      const nextDate = new Date(base.getTime());
      if (target.recurrence === 'daily') nextDate.setDate(nextDate.getDate() + 1);
      else if (target.recurrence === 'weekly') nextDate.setDate(nextDate.getDate() + 7);
      else if (target.recurrence === 'monthly') nextDate.setMonth(nextDate.getMonth() + 1);
      nextOccurrence = {
        ...target,
        id: uid('n'),
        completed: false,
        dueAt: nextDate.toISOString(),
        createdAt: new Date().toISOString(),
      };
    }

    setNotes((prev) => {
      const mapped = prev.map((n) => (n.id === id ? updated : n));
      return nextOccurrence ? [nextOccurrence, ...mapped] : mapped;
    });
    saveNoteToCloud(user.uid, updated).catch(() => {});
    if (nextOccurrence) {
      saveNoteToCloud(user.uid, nextOccurrence).catch(() => {});
      showNotice(`"${target.title}" concluída — próxima ocorrência agendada.`);
    }
  };

  const handleUpdateNote = (updated: NoteItem) => {
    if (!isAuthenticated || !user) return;
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
    saveNoteToCloud(user.uid, updated).catch(() => {});
    showNotice(`Tarefa "${updated.title}" atualizada.`);
  };

  const handleDeleteNote = (id: string) => {
    if (!isAuthenticated || !user) return;
    deleteNoteFromCloud(user.uid, id).catch(() => {});
    setNotes((prev) => prev.filter((n) => n.id !== id));
    showNotice('Nota eliminada.');
  };

  const handleResolvePendingAction = async (
    messageId: string,
    actionId: string,
    decision: 'confirm' | 'cancel'
  ) => {
    if (!isAuthenticated || !user) return;
    const conv = conversations.find((c) => c.id === activeConversationId);
    const targetMsg = conv?.messages.find((m) => m.id === messageId);
    const targetAction = targetMsg?.pendingActions?.find((pa) => pa.id === actionId);
    if (!conv || !targetAction || targetAction.status !== 'pending') return;

    if (decision === 'confirm') {
      if (targetAction.kind === 'device' && targetAction.payload.deviceId) {
        if (!hasSurveillanceAccess) {
          showNotice('Ativa o plano Vigilância Pro para controlar dispositivos.');
          setPlanModalOpen(true);
          return;
        }
        const dev = smartDevices.find((d) => d.id === targetAction.payload.deviceId);
        if (dev) {
          await handleExecuteSmartAction(
            dev,
            targetAction.payload.action || 'alternar',
            targetAction.payload.value
          );
        } else {
          showNotice('Dispositivo não encontrado na lista atual.');
        }
      } else if (targetAction.kind === 'routine' && targetAction.payload.routineId) {
        if (!hasSurveillanceAccess) {
          showNotice('Ativa o plano Vigilância Pro para executar rotinas.');
          setPlanModalOpen(true);
          return;
        }
        await handleRunRoutine(targetAction.payload.routineId);
      } else if (targetAction.kind === 'delete_note' && targetAction.payload.noteId) {
        handleDeleteNote(targetAction.payload.noteId);
      } else if (targetAction.kind === 'calendar_create') {
        if (!isOwner) return;
        let wsToken = getWorkspaceAccessToken();
        if (!wsToken) {
          try {
            wsToken = await connectGoogleWorkspace();
          } catch {
            showNotice('Autoriza o Google Workspace para agendar este evento.');
            return;
          }
        }
        try {
          await createCalendarEvent(wsToken, {
            summary: targetAction.payload.summary || 'Evento Luci',
            startIso: targetAction.payload.startIso || new Date().toISOString(),
            endIso: targetAction.payload.endIso,
            location: targetAction.payload.location,
            description: targetAction.payload.description,
            timeZone: settings.timezone,
          });
          fetchCalendarEvents(wsToken, 15).then(setWorkspaceEvents).catch(() => {});
          sounds.playSuccess();
          showNotice('Evento criado na Agenda Google.');
        } catch (err: any) {
          if (err instanceof WorkspaceAuthError) {
            handleWorkspaceTokenExpired();
            showNotice('Sessão Google expirada. Volta a ligar e confirma novamente.');
          } else {
            showNotice(err?.message || 'Não foi possível criar o evento na Agenda.');
          }
          return;
        }
      } else if (targetAction.kind === 'gmail_send') {
        if (!isOwner) return;
        let wsToken = getWorkspaceAccessToken();
        if (!wsToken) {
          try {
            wsToken = await connectGoogleWorkspace();
          } catch {
            showNotice('Autoriza o Google Workspace para enviar este e-mail.');
            return;
          }
        }
        try {
          await sendGmailMessage(wsToken, {
            to: targetAction.payload.to || '',
            subject: targetAction.payload.subject || '(Sem assunto)',
            body: targetAction.payload.body || '',
          });
          fetchGmailMessages(wsToken, '', 12).then(setWorkspaceEmails).catch(() => {});
          sounds.playSuccess();
          showNotice(`E-mail enviado para ${targetAction.payload.to || 'destinatário'}.`);
        } catch (err: any) {
          if (err instanceof WorkspaceAuthError) {
            handleWorkspaceTokenExpired();
            showNotice('Sessão Google expirada. Volta a ligar e confirma novamente.');
          } else {
            showNotice(err?.message || 'Não foi possível enviar o e-mail.');
          }
          return;
        }
      }
    } else {
      showNotice('Ação sensível cancelada.');
    }

    const nextStatus: PendingActionItem['status'] =
      decision === 'confirm' ? 'confirmed' : 'cancelled';
    const nextConv: Conversation = {
      ...conv,
      updatedAt: new Date().toISOString(),
      messages: conv.messages.map((m) =>
        m.id !== messageId
          ? m
          : {
              ...m,
              pendingActions: m.pendingActions?.map((pa) =>
                pa.id === actionId ? { ...pa, status: nextStatus } : pa
              ),
            }
      ),
    };

    setConversations((prev) => prev.map((c) => (c.id === nextConv.id ? nextConv : c)));
    saveConversationToCloud(user.uid, nextConv).catch(() => {});
  };

  const handleUpdateSettings = (newSettings: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...newSettings };
      if (user) {
        updateAccountSettingsInCloud(user.uid, next).catch(() => {});
      }
      return next;
    });
  };

  const handleExportAllData = () => {
    if (!isAuthenticated || !user) return;
    const backup = {
      version: '4.0',
      exportedAt: new Date().toISOString(),
      conversations,
      memories,
      notes,
      ...(hasSurveillanceAccess ? { smartDevices, homeLogs } : {}),
      settings,
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `luci-backup-${isOwner ? 'proprietario' : 'conta'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleResetAllData = () => {
    if (!isAuthenticated || !user) return;
    conversations.forEach((c) => deleteConversationFromCloud(user.uid, c.id).catch(() => {}));
    memories.forEach((m) => deleteMemoryFromCloud(user.uid, m.id).catch(() => {}));
    notes.forEach((n) => deleteNoteFromCloud(user.uid, n.id).catch(() => {}));
    if (hasSurveillanceAccess) {
      smartDevices.forEach((d) => deleteSmartDeviceFromCloud(user.uid, d.id, isOwner).catch(() => {}));
    }
    clearDeviceCacheForUser(user.uid).catch(() => {});

    const freshConv = createEmptyConversation();
    setConversations([freshConv]);
    setActiveConversationId(freshConv.id);
    setMemories([]);
    setNotes([]);
    setSmartDevices([]);
    setHomeLogs([]);
    setOfflineAlertCount(0);
    setCacheStats(null);
    setSettings(DEFAULT_SETTINGS);
    showNotice('Todos os dados desta conta foram limpos.');
  };

  const handleClearDeviceCache = async () => {
    if (!user) return;
    await clearDeviceCacheForUser(user.uid);
    const stats = await getDeviceCacheStats(user.uid);
    setCacheStats(stats);
    setOfflineAlertCount(stats.queuedOfflineAlerts);
    sounds.playSuccess();
    showNotice('Cache local deste dispositivo limpa.');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0D0F12] text-[#E8ECEF] selection:bg-[#B4FF39] selection:text-[#0D0F12]">
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      <Sidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        activeTab={activeTab}
        memoryCount={memories.length}
        noteCount={notes.length}
        smartHomeDeviceCount={smartDevices.length}
        isOwner={isOwner}
        hasSurveillanceAccess={hasSurveillanceAccess}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onSelectTab={(tab) => {
          if (!isAuthenticated && tab !== 'chat') {
            handleOpenLogin();
            return;
          }
          if (tab === 'workspace' && !isOwner) return;
          if (tab === 'smarthome' && !hasSurveillanceAccess) {
            setPlanModalOpen(true);
            return;
          }
          setActiveTab(tab);
        }}
        onOpenPlanModal={() => setPlanModalOpen(true)}
        onNewConversation={handleNewConversation}
        onSelectConversation={setActiveConversationId}
        onDeleteConversation={handleDeleteConversation}
        onRenameConversation={handleRenameConversation}
        onTogglePin={handleTogglePin}
        user={user}
        authLoading={authLoading}
        authError={authError}
        onLogin={handleOpenLogin}
        onLogout={handleLogout}
        onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
      />

      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        {isAuthenticated && (
          <FocusTimerBar
            timer={focusTimer}
            pendingNotes={notes.filter((n) => !n.completed)}
            onStartPause={() =>
              setFocusTimer((prev) => {
                const defaultSecs =
                  prev.preset === 'deep50' ? 50 * 60 : prev.preset === 'break5' ? 5 * 60 : 25 * 60;
                const resetNeeded = prev.secondsLeft <= 0;
                return {
                  ...prev,
                  isRunning: !prev.isRunning,
                  secondsLeft: resetNeeded ? defaultSecs : prev.secondsLeft,
                  completedSession: false,
                };
              })
            }
            onReset={() =>
              setFocusTimer((prev) => ({
                ...prev,
                isRunning: false,
                secondsLeft:
                  prev.preset === 'deep50' ? 50 * 60 : prev.preset === 'break5' ? 5 * 60 : 25 * 60,
                completedSession: false,
              }))
            }
            onSelectPreset={(preset: FocusPreset) =>
              setFocusTimer((prev) => ({
                ...prev,
                isRunning: false,
                preset,
                secondsLeft:
                  preset === 'deep50' ? 50 * 60 : preset === 'break5' ? 5 * 60 : 25 * 60,
                completedSession: false,
              }))
            }
            onSelectLinkedNote={(noteId) =>
              setFocusTimer((prev) => ({ ...prev, linkedNoteId: noteId }))
            }
            onCompleteLinkedNote={(noteId) => {
              handleToggleCompleteNote(noteId);
              setFocusTimer((prev) => ({ ...prev, linkedNoteId: null }));
            }}
            onClose={() =>
              setFocusTimer((prev) => ({ ...prev, isOpen: false, isRunning: false }))
            }
          />
        )}

        {activeTab === 'chat' && (
          <ChatView
            messages={currentConversation.messages}
            luciState={luciState}
            audioLevel={audioLevel}
            speechBump={speechBump}
            input={input}
            isBusy={isBusy}
            isListening={isListening}
            isOwner={isOwner}
            isAuthenticated={isAuthenticated}
            hasSurveillanceAccess={hasSurveillanceAccess}
            onOpenPlanModal={() => setPlanModalOpen(true)}
            settings={settings}
            notes={isAuthenticated ? notes : []}
            smartDevices={hasSurveillanceAccess ? smartDevices : []}
            onInputChange={setInput}
            onSendMessage={sendMessage}
            onGenerateImage={handleGenerateImage}
            onToggleMic={toggleMic}
            onClearChat={handleClearChat}
            onOpenSidebar={() => setSidebarOpen(true)}
            onUpdateSettings={handleUpdateSettings}
            onSelectArtifact={setSelectedArtifact}
            onSpeakText={speakText}
            onToggleCompleteNote={handleToggleCompleteNote}
            onNavigateTab={(tab) => {
              if (!isAuthenticated && tab !== 'chat') {
                handleOpenLogin();
                return;
              }
              if (tab === 'workspace' && !isOwner) return;
              if (tab === 'smarthome' && !hasSurveillanceAccess) {
                setPlanModalOpen(true);
                return;
              }
              setActiveTab(tab);
            }}
            onResolvePendingAction={handleResolvePendingAction}
            onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
            focusBarOpen={focusTimer.isOpen}
            focusRunning={focusTimer.isRunning}
            focusSecondsLeft={focusTimer.secondsLeft}
            onToggleFocusBar={() =>
              setFocusTimer((prev) => ({ ...prev, isOpen: !prev.isOpen }))
            }
            workspaceConnected={Boolean(workspaceToken)}
            workspaceEvents={workspaceEvents}
            onConnectWorkspace={handleConnectWorkspace}
            statusMessage={statusMessage}
          />
        )}

        {hasSurveillanceAccess && activeTab === 'smarthome' && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 border-b border-[#262b33] flex items-center justify-between lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Menu
              </button>
              <span className="font-bold text-sm">Vigilância & Casa</span>
              <div className="w-8" />
            </div>
            <SmartHomeTab
              devices={smartDevices}
              logs={homeLogs}
              isNetworkOnline={isNetworkOnline}
              offlineAlertCount={offlineAlertCount}
              onTriggerTestAlert={handleTriggerTestSurveillanceAlert}
              onToggleCameraMotion={handleToggleCameraMotion}
              onExecuteAction={handleExecuteSmartAction}
              onRunRoutine={handleRunRoutine}
              onSaveDevice={handleSaveSmartDevice}
              onDeleteDevice={handleDeleteSmartDevice}
              onAskLuciCommand={(cmd) => {
                setActiveTab('chat');
                sendMessage(cmd, false);
              }}
            />
          </div>
        )}

        {isAuthenticated && activeTab === 'memory' && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 border-b border-[#262b33] flex items-center justify-between lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Menu
              </button>
              <span className="font-bold text-sm">Memória da Luci</span>
              <div className="w-8" />
            </div>
            <MemoryTab
              memories={memories}
              onAddMemory={handleAddMemory}
              onUpdateMemory={handleUpdateMemory}
              onDeleteMemory={handleDeleteMemory}
              onClearAll={() => {
                if (user) {
                  memories.forEach((m) => deleteMemoryFromCloud(user.uid, m.id).catch(() => {}));
                }
                setMemories([]);
              }}
            />
          </div>
        )}

        {isAuthenticated && activeTab === 'notes' && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 border-b border-[#262b33] flex items-center justify-between lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Menu
              </button>
              <span className="font-bold text-sm">Notas & Tarefas</span>
              <div className="w-8" />
            </div>
            <NotesTab
              notes={notes}
              onAddNote={handleAddNote}
              onUpdateNote={handleUpdateNote}
              onToggleComplete={handleToggleCompleteNote}
              onDeleteNote={handleDeleteNote}
              onStartFocusTask={(noteId) => {
                setFocusTimer((prev) => ({
                  ...prev,
                  isOpen: true,
                  isRunning: true,
                  preset: prev.preset === 'break5' ? 'focus25' : prev.preset,
                  secondsLeft:
                    prev.preset === 'deep50' ? 50 * 60 : 25 * 60,
                  linkedNoteId: noteId,
                  completedSession: false,
                }));
                showNotice('Sessão de foco iniciada na tarefa selecionada.');
              }}
              onAskDailyWrapUp={() => {
                setActiveTab('chat');
                sendMessage(
                  'Faz o resumo de fim do dia: lista as tarefas concluídas hoje, destaca o que ficou pendente e sugere reagendamento para prazos atrasados.',
                  false
                );
              }}
              workspaceConnected={Boolean(isOwner && workspaceToken)}
              onScheduleInCalendar={async (note) => {
                if (!isOwner) return;
                const startDate =
                  note.dueAt && !Number.isNaN(Date.parse(note.dueAt))
                    ? new Date(note.dueAt)
                    : new Date(Math.ceil(Date.now() / (30 * 60_000)) * 30 * 60_000 + 30 * 60_000);
                const endDate = new Date(startDate.getTime() + 60 * 60_000);
                await handleWorkspaceCreateEvent({
                  summary: note.title,
                  startIso: startDate.toISOString(),
                  endIso: endDate.toISOString(),
                  description: note.content || `Categoria: ${note.category}`,
                });
              }}
              onClearCompleted={() => {
                if (user) {
                  notes
                    .filter((n) => n.completed)
                    .forEach((n) => deleteNoteFromCloud(user.uid, n.id).catch(() => {}));
                }
                setNotes((prev) => prev.filter((n) => !n.completed));
              }}
            />
          </div>
        )}

        {isOwner && activeTab === 'workspace' && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 border-b border-[#262b33] flex items-center justify-between lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Menu
              </button>
              <span className="font-bold text-sm">Google Workspace</span>
              <div className="w-8" />
            </div>
            <WorkspaceTab
              workspaceToken={workspaceToken}
              connecting={workspaceConnecting}
              loadingData={workspaceLoading}
              errorMsg={workspaceError}
              events={workspaceEvents}
              emails={workspaceEmails}
              driveFiles={workspaceDriveFiles}
              onConnect={handleConnectWorkspace}
              onDisconnect={handleDisconnectWorkspace}
              onRefresh={() => loadWorkspaceData()}
              onCreateEvent={handleWorkspaceCreateEvent}
              onDeleteEvent={handleWorkspaceDeleteEvent}
              onSendEmail={handleWorkspaceSendEmail}
              onSearchGmail={handleWorkspaceSearchGmail}
              onSearchDrive={handleWorkspaceSearchDrive}
              onAskLuci={(prompt) => {
                setActiveTab('chat');
                sendMessage(prompt, false);
              }}
              onSaveEmailAsNote={(email: WorkspaceEmailDetail) => {
                handleAddNote({
                  title: `E-mail: ${email.subject}`,
                  content: `De: ${email.from}\nData: ${email.date || 'Recente'}\n\n${(
                    email.bodyText || email.snippet
                  ).slice(0, 1800)}`,
                  category: 'Gmail',
                  priority: 'normal',
                  completed: false,
                });
              }}
              onTokenExpired={handleWorkspaceTokenExpired}
            />
          </div>
        )}

        {isAuthenticated && activeTab === 'settings' && (
          <div className="flex-1 overflow-y-auto">
            <div className="p-4 border-b border-[#262b33] flex items-center justify-between lg:hidden">
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[#8A939E] hover:text-[#E8ECEF]"
              >
                Menu
              </button>
              <span className="font-bold text-sm">Definições</span>
              <div className="w-8" />
            </div>
            <SettingsTab
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              availableVoices={availableVoices}
              serverOnline={serverOnline}
              isNetworkOnline={isNetworkOnline}
              user={user}
              isOwner={isOwner}
              hasSurveillanceAccess={hasSurveillanceAccess}
              cacheStats={cacheStats}
              serverVerified={serverVerified}
              onOpenPlanModal={() => setPlanModalOpen(true)}
              onClearDeviceCache={handleClearDeviceCache}
              onSendTestSurveillanceAlert={handleTriggerTestSurveillanceAlert}
              onLogout={handleLogout}
              onExportAllData={handleExportAllData}
              onResetAllData={handleResetAllData}
              onTestVoice={(styleOverride) => {
                const mode = styleOverride || settings.voiceStyle;
                const sample =
                  mode === 'human'
                    ? 'Olá! Sou a Luci. Fico muito feliz em falar contigo assim, com uma voz mais calma, suave e natural. Como te posso ajudar agora?'
                    : 'Olá! Esta é a voz clássica da Luci configurada neste dispositivo.';
                speakText(sample, mode);
              }}
            />
          </div>
        )}
      </div>

      {selectedArtifact && (
        <ArtifactViewer
          artifact={selectedArtifact}
          onClose={() => setSelectedArtifact(null)}
        />
      )}

      <CommandPaletteModal
        isOpen={globalSearchOpen}
        isOwner={isOwner}
        isAuthenticated={isAuthenticated}
        hasSurveillanceAccess={hasSurveillanceAccess}
        conversations={conversations}
        notes={isAuthenticated ? notes : []}
        memories={isAuthenticated ? memories : []}
        smartDevices={hasSurveillanceAccess ? smartDevices : []}
        homeLogs={hasSurveillanceAccess ? homeLogs : []}
        workspaceEvents={isOwner ? workspaceEvents : []}
        workspaceEmails={isOwner ? workspaceEmails : []}
        workspaceDriveFiles={isOwner ? workspaceDriveFiles : []}
        onClose={() => setGlobalSearchOpen(false)}
        onSelectConversation={(id) => setActiveConversationId(id)}
        onNavigateTab={(tab) => {
          if (!isAuthenticated && tab !== 'chat') {
            handleOpenLogin();
            return;
          }
          if (tab === 'workspace' && !isOwner) return;
          if (tab === 'smarthome' && !hasSurveillanceAccess) {
            setPlanModalOpen(true);
            return;
          }
          setActiveTab(tab);
        }}
      />

      <AuthModal
        isOpen={authModalOpen}
        initialView={authModalView}
        pendingEmail={authPendingEmail}
        onClose={() => setAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
        onBeginOtpAuth={handleBeginOtpAuth}
        onRequireOtp={handleRequireOtp}
        onOtpVerified={handleOtpVerified}
        onCancelOtp={handleCancelOtp}
      />

      <PlanUpgradeModal
        isOpen={planModalOpen}
        user={user}
        otpToken={otpToken}
        onClose={() => setPlanModalOpen(false)}
        onRequireAuth={handleOpenLogin}
        onPlanUpdated={({ plan, planStatus, planToken: nextPlanToken }) => {
          setUser((prev) => (prev ? { ...prev, plan, planStatus } : prev));
          if (nextPlanToken) setPlanToken(nextPlanToken);
          sounds.playSuccess();
          if (plan === 'pro' && planStatus !== 'inactive') {
            showNotice('Plano Vigilância Pro ativado com sucesso!');
            setActiveTab('smarthome');
          } else {
            showNotice('Plano alterado para Gratuito.');
          }
        }}
      />

      <OfflineIndicator isOnline={isNetworkOnline} />
    </div>
  );
}
