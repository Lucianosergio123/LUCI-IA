export type LuciState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface TraceItem {
  skill: string;
  input: Record<string, any>;
  out: string;
  err?: boolean;
  data?: any;
}

export interface ArtifactItem {
  id: string;
  type: 'code' | 'markdown' | 'note' | 'json';
  title: string;
  content: string;
  language?: string;
  createdAt: string;
}

export interface FileAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  textContent?: string;
}

export interface WebSource {
  title: string;
  uri: string;
}

export type UserPlan = 'free' | 'pro';
export type PlanStatus = 'inactive' | 'active' | 'trial';

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  emailVerified: boolean;
  role: 'owner' | 'user';
  plan: UserPlan;
  planStatus: PlanStatus;
}

export interface AccountCloudProfile {
  settings: Partial<AppSettings>;
  plan: UserPlan;
  planStatus: PlanStatus;
  planReceipt?: string;
}

export interface DeviceCacheStats {
  uid: string;
  conversationsCount: number;
  memoriesCount: number;
  notesCount: number;
  devicesCount: number;
  logsCount: number;
  queuedOfflineAlerts: number;
  lastSyncedAt?: string;
}

export interface PendingActionItem {
  id: string;
  kind: 'device' | 'routine' | 'delete_note' | 'calendar_create' | 'gmail_send';
  title: string;
  description: string;
  riskLevel: 'high' | 'medium';
  status: 'pending' | 'confirmed' | 'cancelled';
  payload: {
    deviceId?: string;
    action?: string;
    value?: number;
    routineId?: 'sair_de_casa' | 'boa_noite' | 'cheguei_a_casa' | 'modo_trabalho';
    noteId?: string;
    noteTitle?: string;
    summary?: string;
    startIso?: string;
    endIso?: string;
    description?: string;
    location?: string;
    to?: string;
    subject?: string;
    body?: string;
  };
}

export interface WorkspaceCalendarEvent {
  id: string;
  summary: string;
  start: string;
  end: string;
  allDay?: boolean;
  location?: string;
  description?: string;
  htmlLink?: string;
  hangoutLink?: string;
}

export interface WorkspaceEmailSummary {
  id: string;
  threadId?: string;
  subject: string;
  from: string;
  date: string;
  snippet: string;
  unread?: boolean;
}

export interface WorkspaceEmailDetail extends WorkspaceEmailSummary {
  to?: string;
  bodyText: string;
}

export interface WorkspaceDriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  size?: string;
}

export interface Message {
  id: string;
  role: 'user' | 'luci';
  content: string;
  timestamp: string;
  traces?: TraceItem[];
  artifacts?: ArtifactItem[];
  attachments?: FileAttachment[];
  generatedImage?: string;
  sources?: WebSource[];
  webSearchQueries?: string[];
  pendingActions?: PendingActionItem[];
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
  pinned?: boolean;
}

export interface MemoryEntry {
  id: string;
  key: string;
  value: string;
  category: 'perfil' | 'preferencias' | 'projetos' | 'regras' | 'geral';
  updatedAt: string;
}

export type NoteRecurrence = 'none' | 'daily' | 'weekly' | 'monthly';

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  category: string;
  priority: 'low' | 'normal' | 'high';
  createdAt: string;
  completed?: boolean;
  dueAt?: string;
  recurrence?: NoteRecurrence;
}

export type SmartDeviceType = 'door' | 'camera' | 'light' | 'climate' | 'alarm';

export type SmartDeviceStatus =
  | 'locked'
  | 'unlocked'
  | 'online'
  | 'offline'
  | 'recording'
  | 'on'
  | 'off'
  | 'armed'
  | 'disarmed';

export interface SmartDevice {
  id: string;
  name: string;
  room: string;
  type: SmartDeviceType;
  status: SmartDeviceStatus;
  batteryLevel?: number;
  temperature?: number;
  brightness?: number;
  motionDetected?: boolean;
  requiresPin?: boolean;
  webhookUrl?: string;
  streamUrl?: string;
  lastActionBy?: 'owner' | 'luci';
  createdAt: string;
  updatedAt: string;
}

export interface HomeActionLog {
  id: string;
  deviceId: string;
  deviceName: string;
  action: string;
  actor: 'owner' | 'luci';
  status: 'success' | 'blocked' | 'error';
  detail: string;
  createdAt: string;
}

export interface AppSettings {
  speechVoice: string;
  speechRate: number;
  voiceStyle: 'human' | 'robotic';
  autoSpeak: boolean;
  handsFree: boolean;
  soundEffects: boolean;
  tone: 'Direta e Eficiente' | 'Criativa & Didática' | 'Técnica & Concisa';
  userName: string;
  timezone: string;
  orbMode: 'normal' | 'compact' | 'expanded';
  mode: 'server' | 'sim';
}
