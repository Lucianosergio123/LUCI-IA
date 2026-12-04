import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  reauthenticateWithPopup,
  getRedirectResult,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  deleteField,
  Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AccountCloudProfile,
  AppSettings,
  Conversation,
  HomeActionLog,
  MemoryEntry,
  Message,
  NoteItem,
  PlanStatus,
  SmartDevice,
  UserPlan,
} from './types';
import { writeDeviceCachePatch } from './utils/deviceCache';

export const OWNER_EMAIL = 'LucianoSergioAntonio@gmail.com';

export function isOwnerUser(
  user: { email?: string | null; emailVerified?: boolean } | null | undefined
): boolean {
  return Boolean(
    user?.emailVerified &&
      typeof user.email === 'string' &&
      user.email.trim().toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
}

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;

let firestoreInstance: Firestore;
try {
  firestoreInstance = firestoreDatabaseId
    ? initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        firestoreDatabaseId
      )
    : initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      });
} catch {
  firestoreInstance = firestoreDatabaseId
    ? getFirestore(app, firestoreDatabaseId)
    : getFirestore(app);
}

export const db = firestoreInstance;
export const auth = getAuth(app);

setPersistence(auth, browserLocalPersistence).catch(() => {});

export async function setAuthRememberPersistence(remember: boolean) {
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  } catch {}
}

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

const workspaceProvider = new GoogleAuthProvider();
WORKSPACE_SCOPES.forEach((scope) => workspaceProvider.addScope(scope));
workspaceProvider.setCustomParameters({ prompt: 'consent select_account' });

// In-memory ONLY OAuth access token cache (never persisted in localStorage/sessionStorage)
let cachedWorkspaceToken: string | null = null;
const workspaceTokenListeners = new Set<(token: string | null) => void>();

function setCachedWorkspaceToken(token: string | null) {
  cachedWorkspaceToken = token;
  workspaceTokenListeners.forEach((cb) => {
    try {
      cb(cachedWorkspaceToken);
    } catch {}
  });
}

onAuthStateChanged(auth, (firebaseUser) => {
  if (!firebaseUser) {
    setCachedWorkspaceToken(null);
  }
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Validate connection to Firestore on boot
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export async function signInWithGoogle() {
  const result = await signInWithPopup(auth, googleProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken && cachedWorkspaceToken) {
    setCachedWorkspaceToken(credential.accessToken);
  }
  return result;
}

export async function signInWithEmailPassword(email: string, password: string, remember = true) {
  await setAuthRememberPersistence(remember);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmailPassword(
  name: string,
  email: string,
  password: string,
  remember = true
) {
  await setAuthRememberPersistence(remember);
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name.trim()) {
    try {
      await updateProfile(cred.user, { displayName: name.trim().slice(0, 120) });
    } catch {}
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {}
  return cred;
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) throw new Error('Nenhuma conta autenticada.');
  await sendEmailVerification(auth.currentUser);
}

export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

export async function sendPasswordReset(email: string) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function signInWithGoogleRedirect() {
  return signInWithRedirect(auth, googleProvider);
}

export async function consumeGoogleRedirectResult() {
  try {
    const result = await getRedirectResult(auth);
    if (result) {
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken && cachedWorkspaceToken) {
        setCachedWorkspaceToken(credential.accessToken);
      }
    }
    return result;
  } catch {
    return null;
  }
}

export async function connectGoogleWorkspace(): Promise<string> {
  let result;
  if (auth.currentUser) {
    try {
      result = await reauthenticateWithPopup(auth.currentUser, workspaceProvider);
    } catch (err: any) {
      if (err?.code === 'auth/user-mismatch') {
        result = await signInWithPopup(auth, workspaceProvider);
      } else {
        throw err;
      }
    }
  } else {
    result = await signInWithPopup(auth, workspaceProvider);
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('Não foi possível obter autorização para os serviços Google.');
  }
  setCachedWorkspaceToken(credential.accessToken);
  return credential.accessToken;
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearWorkspaceAccessToken() {
  setCachedWorkspaceToken(null);
}

export function subscribeWorkspaceToken(cb: (token: string | null) => void): () => void {
  workspaceTokenListeners.add(cb);
  return () => {
    workspaceTokenListeners.delete(cb);
  };
}

export async function signOutUser() {
  setCachedWorkspaceToken(null);
  return signOut(auth);
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

function toIsoString(val: any): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val.toDate === 'function') {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val) {
    return val;
  }
  return new Date().toISOString();
}

function sanitizeSafeId(raw: string, fallbackPrefix: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36)}`;
}

// Strip oversized inline base64 payloads so Firestore 1MB doc limits are always respected
function sanitizeMessagesForCloud(messages: Message[]): any[] {
  return messages.slice(-100).map((m) => {
    const cleanMsg: Record<string, any> = {
      id: String(m.id || ''),
      role: m.role === 'user' ? 'user' : 'luci',
      content: String(m.content || '').slice(0, 12000),
      timestamp: String(m.timestamp || ''),
    };

    if (Array.isArray(m.sources) && m.sources.length > 0) {
      cleanMsg.sources = m.sources.slice(0, 15).map((s) => ({
        title: String(s.title || '').slice(0, 200),
        uri: String(s.uri || '').slice(0, 1000),
      }));
    }

    if (Array.isArray(m.artifacts) && m.artifacts.length > 0) {
      cleanMsg.artifacts = m.artifacts.slice(0, 5).map((a) => ({
        id: String(a.id || ''),
        type: a.type,
        title: String(a.title || '').slice(0, 150),
        content: String(a.content || '').slice(0, 8000),
        language: a.language ? String(a.language).slice(0, 40) : undefined,
        createdAt: String(a.createdAt || ''),
      }));
    }

    if (Array.isArray(m.attachments) && m.attachments.length > 0) {
      cleanMsg.attachments = m.attachments.slice(0, 5).map((att) => ({
        id: String(att.id || ''),
        name: String(att.name || 'ficheiro').slice(0, 150),
        size: Number(att.size || 0),
        type: String(att.type || 'application/octet-stream').slice(0, 100),
        ...(att.dataUrl && att.dataUrl.length < 30000 ? { dataUrl: att.dataUrl } : {}),
        ...(att.textContent ? { textContent: att.textContent.slice(0, 4000) } : {}),
      }));
    }

    if (m.generatedImage && m.generatedImage.length < 60000) {
      cleanMsg.generatedImage = m.generatedImage;
    }

    if (Array.isArray(m.pendingActions) && m.pendingActions.length > 0) {
      cleanMsg.pendingActions = m.pendingActions.slice(0, 5).map((pa) => ({
        id: String(pa.id || '').slice(0, 64),
        kind: pa.kind,
        title: String(pa.title || '').slice(0, 180),
        description: String(pa.description || '').slice(0, 400),
        riskLevel: pa.riskLevel === 'medium' ? 'medium' : 'high',
        status: ['pending', 'confirmed', 'cancelled'].includes(pa.status) ? pa.status : 'pending',
        payload: {
          ...(pa.payload?.deviceId ? { deviceId: String(pa.payload.deviceId).slice(0, 120) } : {}),
          ...(pa.payload?.action ? { action: String(pa.payload.action).slice(0, 60) } : {}),
          ...(typeof pa.payload?.value === 'number' ? { value: pa.payload.value } : {}),
          ...(pa.payload?.routineId ? { routineId: pa.payload.routineId } : {}),
          ...(pa.payload?.noteId ? { noteId: String(pa.payload.noteId).slice(0, 120) } : {}),
          ...(pa.payload?.noteTitle ? { noteTitle: String(pa.payload.noteTitle).slice(0, 200) } : {}),
          ...(pa.payload?.summary ? { summary: String(pa.payload.summary).slice(0, 200) } : {}),
          ...(pa.payload?.startIso ? { startIso: String(pa.payload.startIso).slice(0, 64) } : {}),
          ...(pa.payload?.endIso ? { endIso: String(pa.payload.endIso).slice(0, 64) } : {}),
          ...(pa.payload?.description ? { description: String(pa.payload.description).slice(0, 1000) } : {}),
          ...(pa.payload?.location ? { location: String(pa.payload.location).slice(0, 200) } : {}),
          ...(pa.payload?.to ? { to: String(pa.payload.to).slice(0, 320) } : {}),
          ...(pa.payload?.subject ? { subject: String(pa.payload.subject).slice(0, 300) } : {}),
          ...(pa.payload?.body ? { body: String(pa.payload.body).slice(0, 4000) } : {}),
        },
      }));
    }

    return cleanMsg;
  });
}

export async function upsertUserAccount(
  user: User,
  settings: AppSettings
): Promise<AccountCloudProfile | null> {
  if (!user.emailVerified) return null;
  const path = `users/${user.uid}/private/account`;
  const ref = doc(db, 'users', user.uid, 'private', 'account');
  const owner = isOwnerUser(user);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const initialPlan: UserPlan = owner ? 'pro' : 'free';
      const initialPlanStatus: PlanStatus = owner ? 'active' : 'inactive';
      await setDoc(ref, {
        uid: user.uid,
        email: String(user.email || '').slice(0, 320),
        displayName: String(user.displayName || settings.userName || 'Utilizador').slice(0, 120),
        photoURL: String(user.photoURL || '').slice(0, 1000),
        userName: String(settings.userName || user.displayName || 'Utilizador').slice(0, 80),
        tone: settings.tone,
        orbMode: settings.orbMode,
        autoSpeak: Boolean(settings.autoSpeak),
        handsFree: Boolean(settings.handsFree),
        soundEffects: Boolean(settings.soundEffects),
        speechRate: Number(settings.speechRate) || 1.05,
        speechVoice: String(settings.speechVoice || '').slice(0, 160),
        voiceStyle: settings.voiceStyle === 'robotic' ? 'robotic' : 'human',
        timezone: String(settings.timezone || 'Africa/Maputo').slice(0, 80),
        plan: initialPlan,
        planStatus: initialPlanStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        settings: {},
        plan: initialPlan,
        planStatus: initialPlanStatus,
      };
    }

    const data = snap.data();
    await updateDoc(ref, {
      email: String(user.email || data.email || '').slice(0, 320),
      displayName: String(user.displayName || data.displayName || 'Utilizador').slice(0, 120),
      photoURL: String(user.photoURL || data.photoURL || '').slice(0, 1000),
      updatedAt: serverTimestamp(),
    });

    const cloudSettings: Partial<AppSettings> = {
      ...(typeof data.userName === 'string' ? { userName: data.userName } : {}),
      ...(data.tone ? { tone: data.tone } : {}),
      ...(data.orbMode ? { orbMode: data.orbMode } : {}),
      ...(typeof data.autoSpeak === 'boolean' ? { autoSpeak: data.autoSpeak } : {}),
      ...(typeof data.handsFree === 'boolean' ? { handsFree: data.handsFree } : {}),
      ...(typeof data.soundEffects === 'boolean' ? { soundEffects: data.soundEffects } : {}),
      ...(typeof data.speechRate === 'number' ? { speechRate: data.speechRate } : {}),
      ...(typeof data.speechVoice === 'string' ? { speechVoice: data.speechVoice } : {}),
      ...(data.voiceStyle === 'human' || data.voiceStyle === 'robotic' ? { voiceStyle: data.voiceStyle } : {}),
      ...(typeof data.timezone === 'string' ? { timezone: data.timezone } : {}),
    };

    const plan: UserPlan = owner ? 'pro' : data.plan === 'pro' ? 'pro' : 'free';
    const planStatus: PlanStatus = owner
      ? 'active'
      : ['active', 'trial'].includes(data.planStatus)
        ? data.planStatus
        : 'inactive';

    return {
      settings: cloudSettings,
      plan,
      planStatus,
      ...(typeof data.planReceipt === 'string' ? { planReceipt: data.planReceipt } : {}),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAccountPlanInCloud(
  uid: string,
  plan: UserPlan,
  planStatus: PlanStatus,
  planReceipt: string
) {
  if (!auth.currentUser?.emailVerified) return;
  const path = `users/${uid}/private/account`;
  const ref = doc(db, 'users', uid, 'private', 'account');
  try {
    await updateDoc(ref, {
      plan,
      planStatus,
      planReceipt: String(planReceipt || '').slice(0, 256),
      planUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    writeDeviceCachePatch(uid, { plan, planStatus }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAccountSettingsInCloud(uid: string, settings: AppSettings) {
  if (!auth.currentUser?.emailVerified) return;
  const path = `users/${uid}/private/account`;
  const ref = doc(db, 'users', uid, 'private', 'account');
  try {
    await updateDoc(ref, {
      userName: String(settings.userName || '').slice(0, 80),
      tone: settings.tone,
      orbMode: settings.orbMode,
      autoSpeak: Boolean(settings.autoSpeak),
      handsFree: Boolean(settings.handsFree),
      soundEffects: Boolean(settings.soundEffects),
      speechRate: Number(settings.speechRate) || 1.05,
      speechVoice: String(settings.speechVoice || '').slice(0, 160),
      voiceStyle: settings.voiceStyle === 'robotic' ? 'robotic' : 'human',
      timezone: String(settings.timezone || 'Africa/Maputo').slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveConversationToCloud(uid: string, conv: Conversation) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(conv.id, 'c');
  const path = `users/${uid}/conversations/${safeId}`;
  const ref = doc(db, 'users', uid, 'conversations', safeId);
  const payload = {
    title: String(conv.title || 'Nova Conversa').slice(0, 200),
    pinned: Boolean(conv.pinned),
    messages: sanitizeMessagesForCloud(conv.messages || []),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteConversationFromCloud(uid: string, convId: string) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(convId, 'c');
  const path = `users/${uid}/conversations/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'conversations', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMemoryToCloud(uid: string, mem: MemoryEntry) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(mem.id, 'm');
  const path = `users/${uid}/memories/${safeId}`;
  const ref = doc(db, 'users', uid, 'memories', safeId);
  const validCat = ['perfil', 'preferencias', 'projetos', 'regras', 'geral'].includes(mem.category)
    ? mem.category
    : 'geral';
  const payload = {
    key: String(mem.key || 'info').slice(0, 120) || 'info',
    value: String(mem.value || '-').slice(0, 2000) || '-',
    category: validCat,
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMemoryFromCloud(uid: string, memId: string) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(memId, 'm');
  const path = `users/${uid}/memories/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveNoteToCloud(uid: string, note: NoteItem) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(note.id, 'n');
  const path = `users/${uid}/notes/${safeId}`;
  const ref = doc(db, 'users', uid, 'notes', safeId);
  const validPriority = ['low', 'normal', 'high'].includes(note.priority) ? note.priority : 'normal';
  const validDueAt =
    typeof note.dueAt === 'string' && note.dueAt.trim()
      ? note.dueAt.trim().slice(0, 64)
      : undefined;
  const validRecurrence =
    note.recurrence && ['none', 'daily', 'weekly', 'monthly'].includes(note.recurrence)
      ? note.recurrence
      : undefined;

  const basePayload: Record<string, any> = {
    title: String(note.title || 'Nota').slice(0, 200) || 'Nota',
    content: String(note.content || '').slice(0, 5000),
    category: String(note.category || 'Geral').slice(0, 60),
    priority: validPriority,
    completed: Boolean(note.completed),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...basePayload,
        dueAt: validDueAt ? validDueAt : deleteField(),
        recurrence: validRecurrence ? validRecurrence : deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...basePayload,
        ...(validDueAt ? { dueAt: validDueAt } : {}),
        ...(validRecurrence ? { recurrence: validRecurrence } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteNoteFromCloud(uid: string, noteId: string) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(noteId, 'n');
  const path = `users/${uid}/notes/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notes', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function getSurveillanceCollectionRoot(isOwner: boolean): 'owners' | 'users' {
  return isOwner ? 'owners' : 'users';
}

export async function saveSmartDeviceToCloud(
  uid: string,
  device: SmartDevice,
  isOwner = true
) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(device.id, 'dev');
  const rootCol = getSurveillanceCollectionRoot(isOwner);
  const path = `${rootCol}/${uid}/devices/${safeId}`;
  const ref = doc(db, rootCol, uid, 'devices', safeId);

  const payload: Record<string, any> = {
    name: String(device.name || 'Dispositivo').slice(0, 120),
    room: String(device.room || 'Casa').slice(0, 80),
    type: ['door', 'camera', 'light', 'climate', 'alarm'].includes(device.type) ? device.type : 'door',
    status: device.status,
    ...(typeof device.batteryLevel === 'number'
      ? { batteryLevel: Math.max(0, Math.min(100, Math.round(device.batteryLevel))) }
      : {}),
    ...(typeof device.temperature === 'number'
      ? { temperature: Math.max(-20, Math.min(60, Number(device.temperature))) }
      : {}),
    ...(typeof device.brightness === 'number'
      ? { brightness: Math.max(0, Math.min(100, Math.round(device.brightness))) }
      : {}),
    ...(typeof device.motionDetected === 'boolean' ? { motionDetected: device.motionDetected } : {}),
    ...(typeof device.requiresPin === 'boolean' ? { requiresPin: device.requiresPin } : {}),
    ...(typeof device.webhookUrl === 'string' && device.webhookUrl
      ? { webhookUrl: device.webhookUrl.slice(0, 1000) }
      : {}),
    ...(typeof device.streamUrl === 'string' && device.streamUrl
      ? { streamUrl: device.streamUrl.slice(0, 1000) }
      : {}),
    ...(device.lastActionBy === 'owner' || device.lastActionBy === 'luci'
      ? { lastActionBy: device.lastActionBy }
      : {}),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid,
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSmartDeviceFromCloud(
  uid: string,
  deviceId: string,
  isOwner = true
) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(deviceId, 'dev');
  const rootCol = getSurveillanceCollectionRoot(isOwner);
  const path = `${rootCol}/${uid}/devices/${safeId}`;
  try {
    await deleteDoc(doc(db, rootCol, uid, 'devices', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendHomeActionLogToCloud(
  uid: string,
  entry: HomeActionLog,
  isOwner = true
) {
  if (!auth.currentUser?.emailVerified) return;
  const safeId = sanitizeSafeId(entry.id, 'log');
  const rootCol = getSurveillanceCollectionRoot(isOwner);
  const path = `${rootCol}/${uid}/home_logs/${safeId}`;
  const ref = doc(db, rootCol, uid, 'home_logs', safeId);

  try {
    await setDoc(ref, {
      uid,
      deviceId: sanitizeSafeId(entry.deviceId, 'dev'),
      deviceName: String(entry.deviceName || 'Dispositivo').slice(0, 120),
      action: String(entry.action || 'comando').slice(0, 80),
      actor: entry.actor === 'luci' ? 'luci' : 'owner',
      status: ['success', 'blocked', 'error'].includes(entry.status) ? entry.status : 'success',
      detail: String(entry.detail || '').slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserData(
  uid: string,
  options: {
    isOwner: boolean;
    hasSurveillanceAccess: boolean;
  },
  callbacks: {
    onConversations: (convs: Conversation[], isFirstSnapshot: boolean) => void;
    onMemories: (mems: MemoryEntry[], isFirstSnapshot: boolean) => void;
    onNotes: (notes: NoteItem[], isFirstSnapshot: boolean) => void;
    onDevices?: (devices: SmartDevice[], isFirstSnapshot: boolean) => void;
    onHomeLogs?: (logs: HomeActionLog[], isFirstSnapshot: boolean) => void;
  }
) {
  const { isOwner, hasSurveillanceAccess } = options;
  let firstConvs = true;
  let firstMems = true;
  let firstNotes = true;
  let firstDevices = true;
  let firstLogs = true;

  const convsPath = `users/${uid}/conversations`;
  const memsPath = `users/${uid}/memories`;
  const notesPath = `users/${uid}/notes`;
  const rootCol = getSurveillanceCollectionRoot(isOwner);
  const devicesPath = `${rootCol}/${uid}/devices`;
  const logsPath = `${rootCol}/${uid}/home_logs`;

  const unsubConvs = onSnapshot(
    query(collection(db, 'users', uid, 'conversations'), where('uid', '==', uid), limit(40)),
    (snap) => {
      const items: Conversation[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || 'Nova Conversa'),
            pinned: Boolean(data.pinned),
            messages: Array.isArray(data.messages) ? data.messages : [],
            createdAt: toIsoString(data.createdAt),
            updatedAt: toIsoString(data.updatedAt),
          };
        })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      writeDeviceCachePatch(uid, { conversations: items }).catch(() => {});
      callbacks.onConversations(items, firstConvs);
      firstConvs = false;
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, convsPath);
    }
  );

  const unsubMems = onSnapshot(
    query(collection(db, 'users', uid, 'memories'), where('uid', '==', uid), limit(100)),
    (snap) => {
      const items: MemoryEntry[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            key: String(data.key || 'info'),
            value: String(data.value || ''),
            category: data.category || 'geral',
            updatedAt: toIsoString(data.updatedAt),
          };
        })
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

      writeDeviceCachePatch(uid, { memories: items }).catch(() => {});
      callbacks.onMemories(items, firstMems);
      firstMems = false;
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, memsPath);
    }
  );

  const unsubNotes = onSnapshot(
    query(collection(db, 'users', uid, 'notes'), where('uid', '==', uid), limit(100)),
    (snap) => {
      const items: NoteItem[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || 'Nota'),
            content: String(data.content || ''),
            category: String(data.category || 'Geral'),
            priority: ['low', 'normal', 'high'].includes(data.priority) ? data.priority : 'normal',
            completed: Boolean(data.completed),
            ...(typeof data.dueAt === 'string' && data.dueAt ? { dueAt: data.dueAt } : {}),
            ...(data.recurrence && ['none', 'daily', 'weekly', 'monthly'].includes(data.recurrence)
              ? { recurrence: data.recurrence }
              : {}),
            createdAt: toIsoString(data.createdAt),
          };
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      writeDeviceCachePatch(uid, { notes: items }).catch(() => {});
      callbacks.onNotes(items, firstNotes);
      firstNotes = false;
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, notesPath);
    }
  );

  let unsubDevices = () => {};
  let unsubLogs = () => {};

  if (hasSurveillanceAccess) {
    if (callbacks.onDevices) {
      const onDevicesCb = callbacks.onDevices;
      unsubDevices = onSnapshot(
        query(collection(db, rootCol, uid, 'devices'), where('uid', '==', uid), limit(40)),
        (snap) => {
          const items: SmartDevice[] = snap.docs
            .map((d) => {
              const data = d.data();
              return {
                id: d.id,
                name: String(data.name || 'Dispositivo'),
                room: String(data.room || 'Casa'),
                type: data.type || 'door',
                status: data.status || 'online',
                ...(typeof data.batteryLevel === 'number' ? { batteryLevel: data.batteryLevel } : {}),
                ...(typeof data.temperature === 'number' ? { temperature: data.temperature } : {}),
                ...(typeof data.brightness === 'number' ? { brightness: data.brightness } : {}),
                ...(typeof data.motionDetected === 'boolean' ? { motionDetected: data.motionDetected } : {}),
                ...(typeof data.requiresPin === 'boolean' ? { requiresPin: data.requiresPin } : {}),
                ...(typeof data.webhookUrl === 'string' ? { webhookUrl: data.webhookUrl } : {}),
                ...(typeof data.streamUrl === 'string' ? { streamUrl: data.streamUrl } : {}),
                ...(data.lastActionBy ? { lastActionBy: data.lastActionBy } : {}),
                createdAt: toIsoString(data.createdAt),
                updatedAt: toIsoString(data.updatedAt),
              };
            })
            .sort((a, b) => a.name.localeCompare(b.name));

          writeDeviceCachePatch(uid, { smartDevices: items }).catch(() => {});
          onDevicesCb(items, firstDevices);
          firstDevices = false;
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, devicesPath);
        }
      );
    }

    if (callbacks.onHomeLogs) {
      const onHomeLogsCb = callbacks.onHomeLogs;
      unsubLogs = onSnapshot(
        query(collection(db, rootCol, uid, 'home_logs'), where('uid', '==', uid), limit(60)),
        (snap) => {
          const items: HomeActionLog[] = snap.docs
            .map((d) => {
              const data = d.data();
              const actorVal: HomeActionLog['actor'] = data.actor === 'luci' ? 'luci' : 'owner';
              const statusVal: HomeActionLog['status'] =
                data.status === 'blocked' || data.status === 'error' ? data.status : 'success';
              return {
                id: d.id,
                deviceId: String(data.deviceId || ''),
                deviceName: String(data.deviceName || ''),
                action: String(data.action || ''),
                actor: actorVal,
                status: statusVal,
                detail: String(data.detail || ''),
                createdAt: toIsoString(data.createdAt),
              };
            })
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 60);

          writeDeviceCachePatch(uid, { homeLogs: items }).catch(() => {});
          onHomeLogsCb(items, firstLogs);
          firstLogs = false;
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, logsPath);
        }
      );
    }
  }

  return () => {
    unsubConvs();
    unsubMems();
    unsubNotes();
    unsubDevices();
    unsubLogs();
  };
}
