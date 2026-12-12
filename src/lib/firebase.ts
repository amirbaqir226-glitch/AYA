import { FirebaseApp, initializeApp } from 'firebase/app';
import { Auth, getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  ChatMessage,
  ChatSession,
  DEFAULT_PREFERENCES,
  DialectCode,
  GeneratedProject,
  UserPreferences,
  WorkspaceTask,
} from '../types/aya';

const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-ayaaiassistant-f7af4f35-9611-4a7b-a7b4-7bd83f278f02';

let app: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;
let authInstance: Auth | null = null;

try {
  app = initializeApp(firebaseConfig);
  dbInstance = getFirestore(app, firestoreDatabaseId);
  authInstance = getAuth(app);
} catch (initError) {
  console.warn('Firebase initialization skipped for guest mode:', initError);
}

export const db = dbInstance as Firestore;
export const auth = authInstance as Auth;

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
];

const basicGoogleProvider = new GoogleAuthProvider();
basicGoogleProvider.setCustomParameters({ prompt: 'select_account' });

const workspaceGoogleProvider = new GoogleAuthProvider();
workspaceGoogleProvider.setCustomParameters({ prompt: 'select_account' });
WORKSPACE_SCOPES.forEach((scope) => workspaceGoogleProvider.addScope(scope));

// Strictly in-memory OAuth access token (never stored in localStorage/sessionStorage)
let cachedWorkspaceToken: string | null = null;

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceToken = null;
}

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
      userId: authInstance?.currentUser?.uid,
      email: authInstance?.currentUser?.email,
      emailVerified: authInstance?.currentUser?.emailVerified,
      isAnonymous: authInstance?.currentUser?.isAnonymous,
      tenantId: authInstance?.currentUser?.tenantId,
      providerInfo:
        authInstance?.currentUser?.providerData?.map((provider) => ({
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

export async function testFirestoreConnection(): Promise<void> {
  if (!dbInstance) return;
  try {
    await getDocFromServer(doc(dbInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline — continuing in local guest mode.');
    }
  }
}

function formatOptionalAuthError(err: unknown): Error | null {
  const code = (err as { code?: string } | null)?.code || '';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return null;
  }
  if (code === 'auth/unauthorized-domain' || code === 'auth/operation-not-supported-in-iframe') {
    return new Error(
      'تسجيل الدخول عبر Google غير متاح في هذا النطاق/الإطار، لكن يمكنك استخدام جميع ميزات AYA مباشرة بدون تسجيل دخول.'
    );
  }
  if (code === 'auth/popup-blocked') {
    return new Error(
      'المتصفح منع نافذة تسجيل الدخول — تسجيل الدخول اختياري تماماً ويمكنك المتابعة مباشرة.'
    );
  }
  return err instanceof Error ? err : new Error('تعذّر إكمال تسجيل الدخول الاختياري.');
}

export async function signInWithGoogleAccount(): Promise<User | null> {
  if (!authInstance) {
    throw new Error('خدمة تسجيل الدخول غير متاحة حالياً، لكن الموقع يعمل بالكامل بدون تسجيل دخول.');
  }
  try {
    const result = await signInWithPopup(authInstance, basicGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedWorkspaceToken = credential.accessToken;
    }
    return result.user;
  } catch (err) {
    const formatted = formatOptionalAuthError(err);
    if (!formatted) return null;
    throw formatted;
  }
}

export async function authorizeWorkspaceAccess(): Promise<string | null> {
  if (!authInstance) {
    throw new Error('خدمة ربط Google Workspace غير متاحة حالياً، لكن جميع ميزات AYA الأخرى تعمل.');
  }
  try {
    const result = await signInWithPopup(authInstance, workspaceGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedWorkspaceToken = credential.accessToken;
    }
    return cachedWorkspaceToken;
  } catch (err) {
    const formatted = formatOptionalAuthError(err);
    if (!formatted) return null;
    throw formatted;
  }
}

export async function signOutAccount(): Promise<void> {
  cachedWorkspaceToken = null;
  if (!authInstance) return;
  await signOut(authInstance);
}

const clampStr = (val: string | undefined, max: number, fallback = ''): string => {
  const s = (val ?? fallback).trim();
  return s.slice(0, max);
};

const safeId = (id: string): string => id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);

export async function loadOrCreateUserProfile(
  user: User,
  guestPrefs: UserPreferences = DEFAULT_PREFERENCES
): Promise<UserPreferences> {
  const userId = safeId(user.uid);
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        dialect: (data.dialect as DialectCode) || DEFAULT_PREFERENCES.dialect,
        voiceProfile: data.voiceProfile || DEFAULT_PREFERENCES.voiceProfile,
        autoSpeak: typeof data.autoSpeak === 'boolean' ? data.autoSpeak : DEFAULT_PREFERENCES.autoSpeak,
        speechRate: typeof data.speechRate === 'number' ? data.speechRate : DEFAULT_PREFERENCES.speechRate,
        speechPitch: typeof data.speechPitch === 'number' ? data.speechPitch : DEFAULT_PREFERENCES.speechPitch,
        customInstructions: data.customInstructions || '',
        outOfControlMode:
          typeof data.outOfControlMode === 'boolean'
            ? data.outOfControlMode
            : DEFAULT_PREFERENCES.outOfControlMode,
        robotConfig: data.robotConfig || DEFAULT_PREFERENCES.robotConfig,
      };
    }

    const payload: Record<string, unknown> = {
      uid: userId,
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'AYA User', 120, 'AYA User'),
      email: clampStr(user.email || 'user@example.com', 200, 'user@example.com'),
      dialect: guestPrefs.dialect,
      voiceProfile: guestPrefs.voiceProfile,
      autoSpeak: guestPrefs.autoSpeak,
      speechRate: guestPrefs.speechRate,
      speechPitch: guestPrefs.speechPitch,
      customInstructions: guestPrefs.customInstructions,
      outOfControlMode: guestPrefs.outOfControlMode,
      robotConfig: guestPrefs.robotConfig,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      payload.photoURL = clampStr(user.photoURL, 500);
    }

    await setDoc(ref, payload);
    return guestPrefs; // first sign-in keeps the settings the guest already chose
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveUserPreferences(user: User, prefs: UserPreferences): Promise<void> {
  const userId = safeId(user.uid);
  const path = `users/${userId}`;
  try {
    const ref = doc(db, 'users', userId);
    const updatePayload: Record<string, unknown> = {
      displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'AYA User', 120, 'AYA User'),
      dialect: prefs.dialect,
      voiceProfile: prefs.voiceProfile,
      autoSpeak: Boolean(prefs.autoSpeak),
      speechRate: Math.min(2, Math.max(0.5, Number(prefs.speechRate) || 1.0)),
      speechPitch: Math.min(2, Math.max(0.5, Number(prefs.speechPitch) || 1.0)),
      customInstructions: clampStr(prefs.customInstructions, 4000),
      outOfControlMode: Boolean(prefs.outOfControlMode),
      robotConfig: {
        color: clampStr(prefs.robotConfig.color, 32, 'orange'),
        eyeStyle: clampStr(prefs.robotConfig.eyeStyle, 32, 'kawaii'),
        accessory: clampStr(prefs.robotConfig.accessory, 32, 'headphones'),
      },
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      updatePayload.photoURL = clampStr(user.photoURL, 500);
    }
    await updateDoc(ref, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserChats(uid: string): Promise<ChatSession[]> {
  const userId = safeId(uid);
  const path = `users/${userId}/chats`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        return {
          id: d.id,
          title: data.title || 'New Conversation',
          mode: (data.mode === 'task' ? 'task' : data.mode === 'hard' ? 'hard' : 'chat') as 'chat' | 'task' | 'hard',
          dialect: (data.dialect as DialectCode) || 'ar-EG',
          activeSecondAgent: data.activeSecondAgent,
          updatedAtMs: updated,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertChatSession(uid: string, session: ChatSession, isNew: boolean): Promise<void> {
  const userId = safeId(uid);
  const chatId = safeId(session.id);
  const path = `users/${userId}/chats/${chatId}`;
  try {
    const ref = doc(db, 'users', userId, 'chats', chatId);
    if (isNew) {
      const payload: Record<string, unknown> = {
        id: chatId,
        userId,
        title: clampStr(session.title, 200, 'New Conversation'),
        mode: session.mode,
        dialect: session.dialect,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (session.activeSecondAgent) {
        payload.activeSecondAgent = clampStr(session.activeSecondAgent, 80);
      }
      await setDoc(ref, payload);
    } else {
      const payload: Record<string, unknown> = {
        title: clampStr(session.title, 200, 'Conversation'),
        mode: session.mode,
        dialect: session.dialect,
        updatedAt: serverTimestamp(),
      };
      if (session.activeSecondAgent) {
        payload.activeSecondAgent = clampStr(session.activeSecondAgent, 80);
      }
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const userId = safeId(uid);
  const cId = safeId(chatId);
  const path = `users/${userId}/chats/${cId}/messages`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const created = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        return {
          id: d.id,
          role: data.role,
          agentName: data.agentName,
          agentRole: data.agentRole,
          content: data.content || '',
          generatedHtml: data.generatedHtml,
          generatedTitle: data.generatedTitle,
          generatedImageUrl: data.generatedImageUrl,
          generatedImageTitle: data.generatedImageTitle,
          createdAtMs: created,
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(uid: string, chatId: string, msg: ChatMessage): Promise<void> {
  const userId = safeId(uid);
  const cId = safeId(chatId);
  const mId = safeId(msg.id);
  const path = `users/${userId}/chats/${cId}/messages/${mId}`;
  try {
    const ref = doc(db, 'users', userId, 'chats', cId, 'messages', mId);
    const payload: Record<string, unknown> = {
      id: mId,
      userId,
      chatId: cId,
      role: msg.role,
      content: clampStr(msg.content, 60000, '...'),
      createdAt: serverTimestamp(),
    };
    if (msg.agentName) payload.agentName = clampStr(msg.agentName, 80);
    if (msg.agentRole) payload.agentRole = clampStr(msg.agentRole, 120);
    if (msg.generatedHtml) payload.generatedHtml = msg.generatedHtml.slice(0, 250000);
    if (msg.generatedTitle) payload.generatedTitle = clampStr(msg.generatedTitle, 200);
    if (msg.generatedImageUrl) payload.generatedImageUrl = msg.generatedImageUrl.slice(0, 150000);
    if (msg.generatedImageTitle) payload.generatedImageTitle = clampStr(msg.generatedImageTitle, 200);
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteChatSession(uid: string, chatId: string): Promise<void> {
  const userId = safeId(uid);
  const cId = safeId(chatId);
  const path = `users/${userId}/chats/${cId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'chats', cId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserProjects(uid: string): Promise<GeneratedProject[]> {
  const userId = safeId(uid);
  const path = `users/${userId}/projects`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        return {
          id: d.id,
          title: data.title || 'Untitled Project',
          category: data.category || 'website',
          html: data.html || '',
          prompt: data.prompt || '',
          updatedAtMs: updated,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserProject(uid: string, project: GeneratedProject): Promise<void> {
  const userId = safeId(uid);
  const pId = safeId(project.id);
  const path = `users/${userId}/projects/${pId}`;
  try {
    const ref = doc(db, 'users', userId, 'projects', pId);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        title: clampStr(project.title, 200, 'AYA Project'),
        category: project.category,
        html: project.html.slice(0, 300000),
        prompt: clampStr(project.prompt, 4000, ''),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: pId,
        userId,
        title: clampStr(project.title, 200, 'AYA Project'),
        category: project.category,
        html: project.html.slice(0, 300000),
        prompt: clampStr(project.prompt, 4000, ''),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteUserProject(uid: string, projectId: string): Promise<void> {
  const userId = safeId(uid);
  const pId = safeId(projectId);
  const path = `users/${userId}/projects/${pId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'projects', pId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserTasks(uid: string): Promise<WorkspaceTask[]> {
  const userId = safeId(uid);
  const path = `users/${userId}/tasks`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const updated = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        return {
          id: d.id,
          title: data.title || 'Task',
          type: data.type || 'note',
          status: data.status || 'active',
          durationSeconds: data.durationSeconds,
          endTimeMs: data.endTimeMs,
          details: data.details,
          updatedAtMs: updated,
        };
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserTask(uid: string, task: WorkspaceTask): Promise<void> {
  const userId = safeId(uid);
  const tId = safeId(task.id);
  const path = `users/${userId}/tasks/${tId}`;
  try {
    const ref = doc(db, 'users', userId, 'tasks', tId);
    const payload: Record<string, unknown> = {
      id: tId,
      userId,
      title: clampStr(task.title, 200, 'Task'),
      type: task.type,
      status: task.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof task.durationSeconds === 'number') payload.durationSeconds = task.durationSeconds;
    if (typeof task.endTimeMs === 'number') payload.endTimeMs = task.endTimeMs;
    if (task.details) payload.details = clampStr(task.details, 2000);
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserTaskStatus(
  uid: string,
  taskId: string,
  status: 'active' | 'completed' | 'paused',
  endTimeMs?: number
): Promise<void> {
  const userId = safeId(uid);
  const tId = safeId(taskId);
  const path = `users/${userId}/tasks/${tId}`;
  try {
    const ref = doc(db, 'users', userId, 'tasks', tId);
    const payload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof endTimeMs === 'number') payload.endTimeMs = endTimeMs;
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserTask(uid: string, taskId: string): Promise<void> {
  const userId = safeId(uid);
  const tId = safeId(taskId);
  const path = `users/${userId}/tasks/${tId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'tasks', tId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
