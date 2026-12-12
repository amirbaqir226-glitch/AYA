import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Bot,
  Camera,
  CameraOff,
  Check,
  CheckSquare,
  Cpu,
  Download,
  Ear,
  ExternalLink,
  Flashlight,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Square,
  Trash2,
  UserPlus,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  auth,
  authorizeWorkspaceAccess,
  createUserTask,
  deleteChatSession,
  deleteUserProject,
  deleteUserTask,
  fetchChatMessages,
  fetchUserChats,
  fetchUserProjects,
  fetchUserTasks,
  getWorkspaceAccessToken,
  loadOrCreateUserProfile,
  saveChatMessage,
  saveUserPreferences,
  saveUserProject,
  signInWithGoogleAccount,
  signOutAccount,
  updateUserTaskStatus,
  upsertChatSession,
} from './lib/firebase';
import { playTimerChime, speakText, stopSpeaking } from './lib/speech';
import {
  PermissionSnapshot,
  queryAllPermissions,
  requestAllSitePermissions,
} from './lib/permissions';
import { fetchLocalWeather, isWeatherQuery } from './lib/weather';
import { detectFlashlightCommand, setFlashlightState } from './lib/flashlight';
import { buildWorkspaceContext, isWorkspaceQuery } from './lib/workspace';
import { matchWakeWord, playWakeChime } from './lib/wakeWord';
import {
  downloadSiteForOffline,
  ensureServiceWorkerRegistered,
  getOfflineDownloadedAt,
  loadOfflineSnapshot,
  saveOfflineSnapshot,
  useOnlineStatus,
} from './lib/pwa';
import {
  GAME_SUGGESTION_SETS,
  buildOfflineReply,
  getCachedConvertedGame,
  isGeneralPlayRequest,
  resolveCustomGameFromText,
  saveCachedConvertedGame,
} from './lib/gameCatalog';
import {
  ActiveGameSpec,
  AgentStageMode,
  AppTab,
  ChatMessage,
  ChatSession,
  DEFAULT_PREFERENCES,
  DIALECT_OPTIONS,
  DialectCode,
  GeneratedProject,
  RobotMood,
  SPECIALIST_AGENTS,
  SpecialistAgent,
  UserPreferences,
  WorkspaceTask,
} from './types/aya';
import { AgentStage, AgentStageHandle } from './components/AgentStage';
import { PushToTalkButton } from './components/PushToTalkButton';
import { LivePreviewPanel } from './components/LivePreviewPanel';
import { AyaGameArena } from './components/AyaGameArena';
import { SettingsModal } from './components/SettingsModal';
import { TaskWorkspace } from './components/TaskWorkspace';
import { HardTasksWorkspace } from './components/HardTasksWorkspace';
import { AgentCollaboratorModal } from './components/AgentCollaboratorModal';

const LOCAL_PREFS_KEY = 'aya_preferences_v1';
const WAKE_WORD_PREF_KEY = 'aya_wake_word_v1';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function isImageGenerationRequest(text: string): boolean {
  const lower = text.toLowerCase();
  return /^(generate|create|draw|paint|illustrate|design|make)\s+(an?\s+)?(image|picture|photo|illustration|artwork|poster|logo)\b|ارسم|اصنع\s*صورة|ولد\s*صورة|صمم\s*صورة|اعمل\s*صورة|وێنە|دروستكردنی\s*وێنە|dibuja|genera\s+una\s+imagen/i.test(
    lower
  );
}

function sanitizeFilename(title: string, fallback = 'aya-art'): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

function downloadSvgDataUrl(title: string, dataUrl: string): void {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${sanitizeFilename(title)}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function downloadDataUrlAsPng(title: string, dataUrl: string): void {
  const img = new window.Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 800;
    canvas.height = img.naturalHeight || 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      downloadSvgDataUrl(title, dataUrl);
      return;
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) {
        downloadSvgDataUrl(title, dataUrl);
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${sanitizeFilename(title)}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 'image/png');
  };
  img.onerror = () => downloadSvgDataUrl(title, dataUrl);
  img.src = dataUrl;
}

function loadLocalPrefs(): UserPreferences {
  try {
    const raw = localStorage.getItem(LOCAL_PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
      robotConfig: { ...DEFAULT_PREFERENCES.robotConfig, ...(parsed.robotConfig || {}) },
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const initialOffline = useMemo(() => loadOfflineSnapshot(), []);

  const [user, setUser] = useState<User | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadLocalPrefs());

  const [activeTab, setActiveTab] = useState<AppTab>('chat');
  const [stageMode, setStageMode] = useState<AgentStageMode>('robot');
  const [robotMood, setRobotMood] = useState<RobotMood>('idle');

  const [sessions, setSessions] = useState<ChatSession[]>(() => initialOffline?.sessions || []);
  const [activeChatId, setActiveChatId] = useState<string>(() =>
    initialOffline?.sessions?.[0]?.id || `chat_${Date.now()}`
  );
  const [chatCreatedInCloud, setChatCreatedInCloud] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const firstId = initialOffline?.sessions?.[0]?.id;
    return firstId && initialOffline?.messagesByChat?.[firstId]
      ? initialOffline.messagesByChat[firstId]
      : [];
  });
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>(
    () => initialOffline?.messagesByChat || {}
  );
  const [tasks, setTasks] = useState<WorkspaceTask[]>(() => initialOffline?.tasks || []);
  const [projects, setProjects] = useState<GeneratedProject[]>(() => initialOffline?.projects || []);

  const [offlineDownloadedAt, setOfflineDownloadedAt] = useState<number | null>(() =>
    getOfflineDownloadedAt()
  );
  const [isDownloadingOffline, setIsDownloadingOffline] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

  const [inputText, setInputText] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [imageMode, setImageMode] = useState(false);

  const [activeGame, setActiveGame] = useState<ActiveGameSpec | null>(null);
  const [gameSetIndex, setGameSetIndex] = useState(0);
  const [customGameInputs, setCustomGameInputs] = useState<Record<string, string>>({});

  const [wakeWordEnabled, setWakeWordEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(WAKE_WORD_PREF_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [wakeWordCapturing, setWakeWordCapturing] = useState(false);
  const [pttActive, setPttActive] = useState(false);
  const [flashlightState, setFlashlightUiState] = useState<{
    active: boolean;
    mode: 'hardware' | 'screen';
  }>({ active: false, mode: 'hardware' });
  const [workspaceConnected, setWorkspaceConnected] = useState<boolean>(() =>
    Boolean(getWorkspaceAccessToken())
  );

  const [activeSecondAgent, setActiveSecondAgent] = useState<SpecialistAgent | null>(null);
  const [agentModalOpen, setAgentModalOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [permissions, setPermissions] = useState<PermissionSnapshot>({
    microphone: 'prompt',
    camera: 'prompt',
    notifications: 'prompt',
    geolocation: 'prompt',
  });
  const [permissionBannerDismissed, setPermissionBannerDismissed] = useState(false);

  const [previewProject, setPreviewProject] = useState<{
    id?: string;
    title: string;
    category: 'website' | 'game' | 'tool';
    html: string;
    prompt: string;
  } | null>(null);

  const stageRef = useRef<AgentStageHandle | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const prefSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alertedTimersRef = useRef<Set<string>>(new Set());

  const wakeRecognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const wakeCapturingRef = useRef(false);
  const wakeCommandBufferRef = useRef('');
  const wakeSilenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendMessageRef = useRef<(rawText: string, fromVoice?: boolean) => Promise<void>>(
    async () => {}
  );

  const currentDialect = useMemo(
    () => DIALECT_OPTIONS.find((d) => d.code === preferences.dialect) || DIALECT_OPTIONS[0],
    [preferences.dialect]
  );

  useEffect(() => {
    ensureServiceWorkerRegistered();
  }, []);

  // Keep local offline cache mirrored whenever app data updates
  useEffect(() => {
    const nextMap = { ...messagesByChat, [activeChatId]: messages };
    saveOfflineSnapshot({
      preferences,
      sessions,
      messagesByChat: nextMap,
      tasks,
      projects,
      savedAtMs: Date.now(),
    });
  }, [activeChatId, messages, messagesByChat, preferences, projects, sessions, tasks]);

  // Startup connection check & optional Auth listener (never blocks immediate guest use)
  useEffect(() => {
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        setUser(firebaseUser);
        setWorkspaceConnected(Boolean(getWorkspaceAccessToken()));

        if (firebaseUser && navigator.onLine) {
          try {
            const [profile, loadedChats, loadedProjects, loadedTasks] = await Promise.all([
              loadOrCreateUserProfile(firebaseUser, loadLocalPrefs()),
              fetchUserChats(firebaseUser.uid),
              fetchUserProjects(firebaseUser.uid),
              fetchUserTasks(firebaseUser.uid),
            ]);
            setPreferences(profile);
            try {
              localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(profile));
            } catch {
              // Ignore storage restrictions
            }
            // Merge instead of replace so nothing the guest created locally disappears on sign-in
            const mergeById = <T extends { id: string }>(local: T[], cloud: T[]): T[] => {
              const ids = new Set(cloud.map((c) => c.id));
              return [...cloud, ...local.filter((l) => !ids.has(l.id))];
            };
            setSessions((prev) => mergeById(prev, loadedChats));
            setProjects((prev) => mergeById(prev, loadedProjects));
            setTasks((prev) => mergeById(prev, loadedTasks));
          } catch (err) {
            console.warn('Cloud profile sync skipped:', err);
          }
        } else if (!firebaseUser) {
          setWorkspaceConnected(false);
        }
      },
      (authErr) => {
        console.warn('Optional auth listener skipped for guest session:', authErr);
        setUser(null);
      }
    );

    return () => unsubscribe();
  }, []);

  // Read (never prompt for) device permission state on startup
  useEffect(() => {
    let active = true;
    const initPermissions = async () => {
      try {
        const snap = await queryAllPermissions();
        if (!active) return;
        // Only read the current state. Permissions are requested on demand
        // (mic when pressing the mic button, camera in webcam mode, ...), never on page load.
        setPermissions(snap);
      } catch {
        // Ignore permission query failures on restricted browsers
      }
    };
    void initPermissions();
    return () => {
      active = false;
    };
  }, []);

  const handleRequestAllPermissions = useCallback(async () => {
    const updated = await requestAllSitePermissions();
    setPermissions(updated);
    if (
      updated.microphone === 'granted' &&
      updated.camera === 'granted' &&
      updated.notifications === 'granted' &&
      updated.geolocation === 'granted'
    ) {
      setPermissionBannerDismissed(true);
    }
  }, []);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  // Monitor active countdown timers for completion alert
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now();
      tasks.forEach((task) => {
        if (
          task.type === 'timer' &&
          task.status === 'active' &&
          task.endTimeMs &&
          now >= task.endTimeMs &&
          !alertedTimersRef.current.has(task.id)
        ) {
          alertedTimersRef.current.add(task.id);
          playTimerChime();
          if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification('AYA Timer Complete', { body: task.title });
            } catch {
              // Ignore notification failure
            }
          }
          setTasks((prev) =>
            prev.map((t) => (t.id === task.id ? { ...t, status: 'completed' } : t))
          );
          if (user) {
            void updateUserTaskStatus(user.uid, task.id, 'completed', task.endTimeMs).catch(
              () => {}
            );
          }
        }
      });
    }, 1000);
    return () => clearInterval(id);
  }, [tasks, user]);

  const updatePreferences = useCallback(
    (next: UserPreferences) => {
      setPreferences(next);
      try {
        localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage restrictions
      }
      if (user) {
        if (prefSaveTimeoutRef.current) clearTimeout(prefSaveTimeoutRef.current);
        prefSaveTimeoutRef.current = setTimeout(() => {
          void saveUserPreferences(user, next).catch((err) => {
            console.warn('Preference sync skipped:', err);
          });
        }, 700);
      }
    },
    [user]
  );

  const handleSignIn = async () => {
    setErrorBanner(null);
    try {
      const signedInUser = await signInWithGoogleAccount();
      if (signedInUser) {
        setWorkspaceConnected(Boolean(getWorkspaceAccessToken()));
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'تعذّر تسجيل الدخول — يمكنك مواصلة استخدام AYA مباشرة بدون تسجيل.'
      );
    }
  };

  const handleAuthorizeWorkspace = async () => {
    setErrorBanner(null);
    try {
      const token = await authorizeWorkspaceAccess();
      if (token) {
        setWorkspaceConnected(true);
      }
    } catch (err) {
      setErrorBanner(
        err instanceof Error
          ? err.message
          : 'تعذّر ربط Google Workspace — باقي ميزات AYA تعمل بشكل طبيعي.'
      );
    }
  };

  const handleSignOut = async () => {
    stopSpeaking();
    await signOutAccount();
    setWorkspaceConnected(false);
    setActiveChatId(`chat_${Date.now()}`);
    setChatCreatedInCloud(false);
    setMessages([]);
  };

  const handleToggleFlashlight = useCallback(async (forceEnable?: boolean) => {
    const next = typeof forceEnable === 'boolean' ? forceEnable : !flashlightState.active;
    const res = await setFlashlightState(next);
    setFlashlightUiState(res);
  }, [flashlightState.active]);

  const handleToggleWakeWord = useCallback(() => {
    setWakeWordEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(WAKE_WORD_PREF_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const handleNewChat = () => {
    stopSpeaking();
    const newId = `chat_${Date.now()}`;
    setActiveChatId(newId);
    setChatCreatedInCloud(false);
    setMessages([]);
    setSidebarOpen(false);
  };

  const handleSelectSession = async (session: ChatSession) => {
    stopSpeaking();
    setActiveChatId(session.id);
    setChatCreatedInCloud(true);
    setActiveTab(session.mode);
    if (session.activeSecondAgent) {
      const found = SPECIALIST_AGENTS.find((a) => a.name === session.activeSecondAgent) || null;
      setActiveSecondAgent(found);
    } else {
      setActiveSecondAgent(null);
    }
    setSidebarOpen(false);
    if (user && isOnline) {
      try {
        const loaded = await fetchChatMessages(user.uid, session.id);
        setMessages(loaded);
        setMessagesByChat((prev) => ({ ...prev, [session.id]: loaded }));
      } catch (err) {
        setMessages(messagesByChat[session.id] || []);
        setErrorBanner(err instanceof Error ? err.message : 'Failed to load messages.');
      }
    } else {
      setMessages(messagesByChat[session.id] || []);
    }
  };

  const handleDownloadOffline = async () => {
    setIsDownloadingOffline(true);
    try {
      const nextMap = { ...messagesByChat, [activeChatId]: messages };
      const res = await downloadSiteForOffline({
        preferences,
        sessions,
        messagesByChat: nextMap,
        tasks,
        projects,
        savedAtMs: Date.now(),
      });
      setOfflineDownloadedAt(res.downloadedAtMs);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Offline cache failed.');
    } finally {
      setIsDownloadingOffline(false);
    }
  };

  const handleShareSite = useCallback(async (): Promise<boolean> => {
    const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
    if (!shareUrl) return false;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: 'AYA — AI Assistant, Builder & 1v1 Game Arena',
          text: 'جرّب موقع AYA المجاني للذكاء الاصطناعي وبناء المواقع والألعاب 1 ضد 1:',
          url: shareUrl,
        });
        return true;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setShareCopied(true);
        setTimeout(() => setShareCopied(false), 2200);
        return true;
      }
    } catch {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(shareUrl);
          setShareCopied(true);
          setTimeout(() => setShareCopied(false), 2200);
          return true;
        }
      } catch {
        // Ignore clipboard rejection
      }
    }
    return false;
  }, []);

  const convertAndOpenGame = useCallback(
    async (spec: ActiveGameSpec, messageIdToUpdate?: string) => {
      setPreviewProject(null);
      const query = spec.conversionQuery?.trim();
      const fallbackEng =
        spec.fallbackEngine ||
        (spec.engineType !== 'browser-converted' ? spec.engineType : 'battle-royale');

      if (query) {
        const cached = getCachedConvertedGame(query);
        if (cached) {
          const ready: ActiveGameSpec = {
            ...spec,
            themeTitle: cached.themeTitle,
            engineType: 'browser-converted',
            fallbackEngine: cached.fallbackEngine || fallbackEng,
            browserHtml: cached.browserHtml,
            sourceUrl: cached.sourceUrl || spec.sourceUrl,
            isConverting: false,
          };
          setActiveGame(ready);
          if (messageIdToUpdate) {
            setMessages((prev) =>
              prev.map((m) => (m.id === messageIdToUpdate ? { ...m, launchedGame: ready } : m))
            );
          }
          return;
        }
      }

      if (!query || !isOnline) {
        setActiveGame({
          ...spec,
          engineType: spec.browserHtml ? 'browser-converted' : fallbackEng,
          fallbackEngine: fallbackEng,
          isConverting: false,
        });
        return;
      }

      setActiveGame({
        ...spec,
        fallbackEngine: fallbackEng,
        isConverting: true,
      });

      try {
        const resp = await fetch('/api/convert-game', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query,
            dialect: preferences.dialect,
            outOfControlMode: preferences.outOfControlMode,
          }),
        });
        const data = await resp.json();
        if (!resp.ok || !data.browserHtml) {
          throw new Error(data.error || 'Could not convert game into website.');
        }

        const convertedSpec: ActiveGameSpec = {
          ...spec,
          themeTitle: data.title || spec.themeTitle,
          engineType: 'browser-converted',
          fallbackEngine: fallbackEng,
          browserHtml: data.browserHtml,
          sourceUrl: data.sourceUrl || spec.sourceUrl,
          isConverting: false,
        };

        saveCachedConvertedGame(query, {
          themeTitle: convertedSpec.themeTitle,
          browserHtml: data.browserHtml,
          fallbackEngine: fallbackEng,
          isExternalNotice: convertedSpec.isExternalNotice,
          sourceUrl: convertedSpec.sourceUrl,
        });

        setActiveGame((curr) => (curr && curr.id === spec.id ? convertedSpec : curr));
        if (messageIdToUpdate) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === messageIdToUpdate ? { ...m, launchedGame: convertedSpec } : m
            )
          );
        }
        if (preferences.autoSpeak && data.speakIntro) {
          speakText({
            text: data.speakIntro,
            dialect: preferences.dialect,
            voiceProfile: preferences.voiceProfile,
            rate: preferences.speechRate,
            pitch: preferences.speechPitch,
          });
        }
      } catch {
        setActiveGame((curr) =>
          curr && curr.id === spec.id
            ? {
                ...spec,
                engineType: fallbackEng,
                fallbackEngine: fallbackEng,
                isConverting: false,
              }
            : curr
        );
      }
    },
    [
      isOnline,
      preferences.autoSpeak,
      preferences.dialect,
      preferences.outOfControlMode,
      preferences.speechPitch,
      preferences.speechRate,
      preferences.voiceProfile,
    ]
  );

  const handleLaunchGameFromPicker = useCallback(
    (spec: ActiveGameSpec) => {
      const msgId = `msg_${Date.now()}_game`;
      const reactionLine = spec.conversionQuery
        ? preferences.dialect === 'en-US'
          ? `Converting "${spec.themeTitle}" into a playable 1v1 browser website so only you and I can play together!`
          : `تمام! جاري تحويل رابط/لعبة "${spec.themeTitle}" إلى موقع متصفح 1 ضد 1 حتى تفتح وتلعب بيها أنت وآية سوية!`
        : preferences.outOfControlMode
        ? `يلا! فتحت لك ${spec.themeTitle} — ورّيني إذا تقدر تغلبني 1 ضد 1!`
        : `تمام! فتحت لك لعبة ${spec.themeTitle} — أنا وإنت 1 ضد 1، بالتوفيق!`;

      const ayaMsg: ChatMessage = {
        id: msgId,
        role: 'aya',
        agentName: 'AYA',
        content: reactionLine,
        speakText: reactionLine,
        launchedGame: spec,
        createdAtMs: Date.now(),
      };
      setMessages((prev) => [...prev, ayaMsg]);
      if (spec.conversionQuery) {
        void convertAndOpenGame(spec, msgId);
      } else {
        setPreviewProject(null);
        setActiveGame(spec);
      }
      if (preferences.autoSpeak && !spec.conversionQuery) {
        speakText({
          text: reactionLine,
          dialect: preferences.dialect,
          voiceProfile: preferences.voiceProfile,
          rate: preferences.speechRate,
          pitch: preferences.speechPitch,
        });
      }
    },
    [
      convertAndOpenGame,
      preferences.autoSpeak,
      preferences.dialect,
      preferences.outOfControlMode,
      preferences.speechPitch,
      preferences.speechRate,
      preferences.voiceProfile,
    ]
  );

  const handleDeleteSession = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions((prev) => prev.filter((s) => s.id !== chatId));
    if (activeChatId === chatId) {
      handleNewChat();
    }
    if (user) {
      await deleteChatSession(user.uid, chatId).catch(() => {});
    }
  };

  const handleSpeakMessage = useCallback(
    (msgId: string, textToSpeak: string) => {
      if (speakingMessageId === msgId) {
        stopSpeaking();
        setSpeakingMessageId(null);
        setRobotMood('idle');
        return;
      }

      speakText({
        text: textToSpeak,
        dialect: preferences.dialect,
        voiceProfile: preferences.voiceProfile,
        rate: preferences.speechRate,
        pitch: preferences.speechPitch,
        onStart: () => {
          setSpeakingMessageId(msgId);
          setRobotMood('speaking');
        },
        onEnd: () => {
          setSpeakingMessageId((curr) => (curr === msgId ? null : curr));
          setRobotMood('idle');
        },
      });
    },
    [preferences.dialect, preferences.speechPitch, preferences.speechRate, preferences.voiceProfile, speakingMessageId]
  );

  const handleCreateTimer = useCallback(
    async (title: string, durationSeconds: number) => {
      const now = Date.now();
      const newTask: WorkspaceTask = {
        id: `task_${now}`,
        title: title.slice(0, 200),
        type: 'timer',
        status: 'active',
        durationSeconds,
        endTimeMs: now + durationSeconds * 1000,
        updatedAtMs: now,
      };
      setTasks((prev) => [newTask, ...prev]);
      if (user) {
        try {
          await createUserTask(user.uid, newTask);
        } catch (err) {
          console.error('Task save failed:', err);
        }
      }
    },
    [user]
  );

  const handleToggleTaskStatus = async (task: WorkspaceTask) => {
    const nextStatus: WorkspaceTask['status'] =
      task.type === 'timer'
        ? task.status === 'active'
          ? 'paused'
          : 'active'
        : 'completed';
    let nextEnd = task.endTimeMs;
    if (task.type === 'timer' && nextStatus === 'active') {
      nextEnd = Date.now() + (task.durationSeconds || 60) * 1000;
    }
    setTasks((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, status: nextStatus, endTimeMs: nextEnd } : t))
    );
    if (user) {
      await updateUserTaskStatus(user.uid, task.id, nextStatus, nextEnd).catch(() => {});
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    if (user) {
      await deleteUserTask(user.uid, taskId).catch(() => {});
    }
  };

  const handleSaveProject = async (proj: Omit<GeneratedProject, 'updatedAtMs'>) => {
    const full: GeneratedProject = { ...proj, updatedAtMs: Date.now() };
    setProjects((prev) => {
      const filtered = prev.filter((p) => p.id !== full.id);
      return [full, ...filtered];
    });
    if (user) {
      await saveUserProject(user.uid, full);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (user) {
      await deleteUserProject(user.uid, projectId).catch(() => {});
    }
  };

  const sendMessage = useCallback(
    async (rawText: string, fromVoice = false) => {
      const trimmed = rawText.trim();
      if (!trimmed || isSending) return;

      setErrorBanner(null);
      setInputText('');
      setInterimTranscript('');
      stopSpeaking();

      const now = Date.now();
      const userMsg: ChatMessage = {
        id: `msg_${now}_u`,
        role: 'user',
        content: trimmed,
        createdAtMs: now,
      };

      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setMessagesByChat((prev) => ({ ...prev, [activeChatId]: nextHistory }));
      setIsSending(true);
      setRobotMood('thinking');

      // Persist session & user message locally + to Firestore if online & signed in
      const sessionTitle =
        messages.length === 0
          ? trimmed.slice(0, 60)
          : sessions.find((s) => s.id === activeChatId)?.title || trimmed.slice(0, 60);

      const sessionObj: ChatSession = {
        id: activeChatId,
        title: sessionTitle,
        mode: activeTab,
        dialect: preferences.dialect,
        activeSecondAgent: activeSecondAgent?.name,
        updatedAtMs: now,
      };

      setSessions((prev) => {
        const others = prev.filter((s) => s.id !== activeChatId);
        return [sessionObj, ...others];
      });

      // Offline handling: local text, saved data, local TTS, and 1v1 games (including cached converted sites) work without internet
      if (!isOnline) {
        const offlineRes = buildOfflineReply(
          trimmed,
          preferences.dialect,
          preferences.outOfControlMode
        );
        let offlineGame = offlineRes.launchGame;
        if (offlineGame?.conversionQuery) {
          const cached = getCachedConvertedGame(offlineGame.conversionQuery);
          if (cached) {
            offlineGame = {
              ...offlineGame,
              themeTitle: cached.themeTitle,
              engineType: 'browser-converted',
              fallbackEngine: cached.fallbackEngine,
              browserHtml: cached.browserHtml,
              sourceUrl: cached.sourceUrl || offlineGame.sourceUrl,
            };
          }
        }
        const ayaMsgId = `msg_${Date.now()}_off`;
        const ayaMsg: ChatMessage = {
          id: ayaMsgId,
          role: 'aya',
          agentName: 'AYA',
          content: offlineRes.reply,
          speakText: offlineRes.speakText,
          gameSuggestions: offlineRes.suggestGames,
          launchedGame: offlineGame,
          createdAtMs: Date.now(),
        };
        setMessages((prev) => [...prev, ayaMsg]);
        if (offlineGame) {
          setPreviewProject(null);
          setActiveGame(offlineGame);
        }
        setRobotMood('idle');
        setIsSending(false);
        if (preferences.autoSpeak || fromVoice) {
          handleSpeakMessage(ayaMsgId, offlineRes.speakText);
        }
        return;
      }

      let isNewChat = !chatCreatedInCloud;
      if (user) {
        try {
          await upsertChatSession(user.uid, sessionObj, isNewChat);
          setChatCreatedInCloud(true);
          isNewChat = false;
          await saveChatMessage(user.uid, activeChatId, userMsg);
        } catch (err) {
          console.error('Firestore message save error:', err);
        }
      }

      try {
        // AI Image Generation branch (when Image Mode is ON or explicit image prompt outside Hard tab)
        const shouldGenerateImage =
          imageMode || (activeTab !== 'hard' && isImageGenerationRequest(trimmed));

        if (shouldGenerateImage) {
          const imgResp = await fetch('/api/generate-image', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: trimmed,
              dialect: preferences.dialect,
              aspectRatio: '1:1',
            }),
          });
          const imgData = await imgResp.json();
          if (!imgResp.ok) {
            throw new Error(imgData.error || 'Failed to generate image.');
          }

          const ayaMsgId = `msg_${Date.now()}_img`;
          const caption = imgData.caption || imgData.title || trimmed;
          const safeCloudImageUrl =
            typeof imgData.imageDataUrl === 'string' && imgData.imageDataUrl.length <= 145000
              ? imgData.imageDataUrl
              : undefined;

          const ayaMsg: ChatMessage = {
            id: ayaMsgId,
            role: 'aya',
            agentName: 'AYA',
            content: caption,
            speakText: caption,
            generatedImageUrl: imgData.imageDataUrl,
            generatedImageTitle: imgData.title || 'AYA Artwork',
            createdAtMs: Date.now(),
          };

          setMessages((prev) => [...prev, ayaMsg]);
          if (user) {
            void saveChatMessage(user.uid, activeChatId, {
              ...ayaMsg,
              generatedImageUrl: safeCloudImageUrl,
            }).catch(() => {});
          }

          setRobotMood('idle');
          if (preferences.autoSpeak || fromVoice) {
            handleSpeakMessage(ayaMsgId, caption);
          }
          return;
        }

        // Device Flashlight command detection
        const flashCmd = detectFlashlightCommand(trimmed);
        if (flashCmd === 'on') {
          void handleToggleFlashlight(true);
        } else if (flashCmd === 'off') {
          void handleToggleFlashlight(false);
        }

        // Gather live weather & Google Workspace context in parallel when asked
        let weatherContext: string | undefined;
        let workspaceContext: string | undefined;

        const contextJobs: Promise<void>[] = [];
        if (isWeatherQuery(trimmed)) {
          contextJobs.push(
            fetchLocalWeather()
              .then((w) => {
                weatherContext = w.contextSummary;
              })
              .catch((err) => {
                weatherContext = `Weather lookup unavailable: ${
                  err instanceof Error ? err.message : 'Location access was not granted.'
                }`;
              })
          );
        }

        if (isWorkspaceQuery(trimmed)) {
          const token = getWorkspaceAccessToken();
          if (token) {
            contextJobs.push(
              buildWorkspaceContext(token)
                .then((ctx) => {
                  workspaceContext = ctx;
                })
                .catch((err) => {
                  workspaceContext = `Workspace error: ${
                    err instanceof Error ? err.message : 'Could not access Gmail/Docs.'
                  }`;
                })
            );
          } else {
            workspaceContext =
              'Google Workspace (Gmail/Docs) is not authorized yet in this session. Advise the user to click "Connect Gmail & Docs" in Settings or Sign in with Google again.';
          }
        }

        if (contextJobs.length > 0) {
          await Promise.all(contextJobs);
        }

        const webcamFrame =
          stageMode === 'webcam' ? stageRef.current?.captureFrameBase64() : undefined;

        const resp = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            messages: nextHistory.map((m) => ({
              role: m.role,
              agentName: m.agentName,
              content: m.content,
            })),
            dialect: preferences.dialect,
            mode: activeTab,
            customInstructions: preferences.customInstructions,
            outOfControlMode: preferences.outOfControlMode,
            imageBase64: webcamFrame,
            weatherContext,
            workspaceContext,
            secondAgent: activeSecondAgent
              ? {
                  id: activeSecondAgent.id,
                  name: activeSecondAgent.name,
                  specialty: activeSecondAgent.specialty,
                  persona: activeSecondAgent.persona,
                }
              : null,
          }),
        });

        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to get response from AYA.');
        }

        const ayaData = data.aya;

        if (ayaData.deviceAction === 'flashlight_on') {
          void handleToggleFlashlight(true);
        } else if (ayaData.deviceAction === 'flashlight_off') {
          void handleToggleFlashlight(false);
        }

        const fallbackGame =
          activeTab === 'chat' && !ayaData.generatedApp ? resolveCustomGameFromText(trimmed) : null;

        const launchedGameSpec: ActiveGameSpec | undefined = ayaData.launchGame
          ? {
              id: `game_${Date.now()}`,
              themeTitle: ayaData.launchGame.themeTitle,
              engineType: ayaData.launchGame.engineType,
              fallbackEngine: ayaData.launchGame.engineType,
              conversionQuery:
                ayaData.launchGame.convertQuery || fallbackGame?.conversionQuery || trimmed,
              sourceUrl: fallbackGame?.sourceUrl,
              isExternalNotice: ayaData.launchGame.isExternalNotice ?? fallbackGame?.isExternalNotice,
              sourceNote: ayaData.launchGame.sourceNote,
            }
          : fallbackGame || undefined;

        const shouldShowGameSuggestions =
          Boolean(ayaData.suggestGames) ||
          (activeTab === 'chat' && isGeneralPlayRequest(trimmed) && !launchedGameSpec);

        const ayaMsgId = `msg_${Date.now()}_a`;
        const ayaMsg: ChatMessage = {
          id: ayaMsgId,
          role: 'aya',
          agentName: 'AYA',
          content: ayaData.reply,
          speakText: ayaData.speakText,
          generatedHtml: ayaData.generatedApp?.html,
          generatedTitle: ayaData.generatedApp?.title,
          gameSuggestions: shouldShowGameSuggestions,
          launchedGame: launchedGameSpec,
          createdAtMs: Date.now(),
        };

        const addedMessages: ChatMessage[] = [ayaMsg];

        if (launchedGameSpec) {
          if (launchedGameSpec.conversionQuery) {
            void convertAndOpenGame(launchedGameSpec, ayaMsgId);
          } else {
            setPreviewProject(null);
            setActiveGame(launchedGameSpec);
          }
        }

        // Open Live Preview if HTML generated
        let latestHtml = ayaData.generatedApp?.html as string | undefined;
        let latestTitle = ayaData.generatedApp?.title as string | undefined;
        const latestCategory = (ayaData.generatedApp?.category || 'website') as
          | 'website'
          | 'game'
          | 'tool';

        if (data.secondAgent && data.secondAgent.reply) {
          const agentMsgId = `msg_${Date.now() + 2}_ag`;
          const refinedHtml = data.secondAgent.refinedHtml || undefined;
          if (refinedHtml) {
            latestHtml = refinedHtml;
          }
          const agentMsg: ChatMessage = {
            id: agentMsgId,
            role: 'agent',
            agentName: data.secondAgent.agentName,
            agentRole: data.secondAgent.agentRole,
            content: data.secondAgent.reply,
            speakText: data.secondAgent.speakText,
            generatedHtml: refinedHtml,
            generatedTitle: refinedHtml ? `${latestTitle || 'AYA App'} (Enhanced)` : undefined,
            createdAtMs: Date.now() + 2,
          };
          addedMessages.push(agentMsg);
        }

        setMessages((prev) => [...prev, ...addedMessages]);

        if (user) {
          for (const m of addedMessages) {
            const safeCloudMsg: ChatMessage = m.launchedGame?.browserHtml
              ? {
                  ...m,
                  launchedGame: {
                    ...m.launchedGame,
                    browserHtml: undefined,
                  },
                }
              : m;
            void saveChatMessage(user.uid, activeChatId, safeCloudMsg).catch(() => {});
          }
        }

        if (latestHtml) {
          const projId = `proj_${Date.now()}`;
          const projPayload = {
            id: projId,
            title: latestTitle || 'AYA Creation',
            category: latestCategory,
            html: latestHtml,
            prompt: trimmed,
          };
          setActiveGame(null);
          setPreviewProject(projPayload);
          if (user) {
            void handleSaveProject(projPayload).catch(() => {});
          } else {
            setProjects((prev) => [{ ...projPayload, updatedAtMs: Date.now() }, ...prev]);
          }
        }

        if (ayaData.suggestedTask) {
          const st = ayaData.suggestedTask;
          if (st.type === 'timer' && st.durationSeconds) {
            void handleCreateTimer(st.title, st.durationSeconds);
          } else {
            const nowTask = Date.now();
            const newTask: WorkspaceTask = {
              id: `task_${nowTask}`,
              title: st.title.slice(0, 200),
              type: st.type || 'note',
              status: 'active',
              details: st.details,
              updatedAtMs: nowTask,
            };
            setTasks((prev) => [newTask, ...prev]);
            if (user) {
              void createUserTask(user.uid, newTask).catch(() => {});
            }
          }
        }

        setRobotMood('idle');

        if (preferences.autoSpeak || fromVoice) {
          handleSpeakMessage(ayaMsgId, ayaMsg.speakText || ayaMsg.content);
        }
      } catch (err) {
        setRobotMood('idle');
        setErrorBanner(err instanceof Error ? err.message : 'Something went wrong.');
      } finally {
        setIsSending(false);
      }
    },
    [
      activeChatId,
      activeSecondAgent,
      activeTab,
      chatCreatedInCloud,
      convertAndOpenGame,
      handleCreateTimer,
      handleSpeakMessage,
      handleToggleFlashlight,
      imageMode,
      isOnline,
      isSending,
      messages,
      preferences.autoSpeak,
      preferences.customInstructions,
      preferences.dialect,
      preferences.outOfControlMode,
      sessions,
      stageMode,
      user,
    ]
  );

  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  // Hands-free Always-Listening Wake Word ("أوكيه إيه آي" / "OK AYA") — pauses offline since voice input requires internet
  useEffect(() => {
    const canListen =
      isOnline &&
      wakeWordEnabled &&
      permissions.microphone === 'granted' &&
      !isSending &&
      speakingMessageId === null &&
      !pttActive;

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              SpeechRecognition?: new () => BrowserSpeechRecognition;
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
            }
          ).webkitSpeechRecognition
        : undefined;

    if (!canListen || !SpeechRecognitionCtor) {
      if (wakeSilenceTimerRef.current) {
        clearTimeout(wakeSilenceTimerRef.current);
        wakeSilenceTimerRef.current = null;
      }
      if (wakeRecognitionRef.current) {
        try {
          wakeRecognitionRef.current.onend = null;
          wakeRecognitionRef.current.abort();
        } catch {
          // Ignore
        }
        wakeRecognitionRef.current = null;
      }
      wakeCapturingRef.current = false;
      wakeCommandBufferRef.current = '';
      setWakeWordCapturing(false);
      return;
    }

    let disposed = false;
    const recognition = new SpeechRecognitionCtor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang =
      preferences.dialect === 'ckb-IQ' ? 'ar-IQ' : currentDialect.speechLang || 'en-US';

    const flushCapturedCommand = () => {
      const cmd = wakeCommandBufferRef.current.trim();
      wakeCapturingRef.current = false;
      wakeCommandBufferRef.current = '';
      setWakeWordCapturing(false);
      setRobotMood('idle');
      setInterimTranscript('');
      if (cmd) {
        void sendMessageRef.current(cmd, true);
      }
    };

    const resetSilenceTimer = () => {
      if (wakeSilenceTimerRef.current) {
        clearTimeout(wakeSilenceTimerRef.current);
      }
      wakeSilenceTimerRef.current = setTimeout(flushCapturedCommand, 1600);
    };

    recognition.onresult = (event) => {
      let segmentFinal = '';
      let segmentInterim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript || '';
        if (res.isFinal) {
          segmentFinal += (segmentFinal ? ' ' : '') + text.trim();
        } else {
          segmentInterim += (segmentInterim ? ' ' : '') + text.trim();
        }
      }

      const combined = `${segmentFinal} ${segmentInterim}`.trim();
      if (!combined) return;

      if (!wakeCapturingRef.current) {
        const wake = matchWakeWord(combined);
        if (wake.matched) {
          playWakeChime();
          wakeCapturingRef.current = true;
          setWakeWordCapturing(true);
          setRobotMood('listening');
          wakeCommandBufferRef.current = wake.trailingCommand;
          setInterimTranscript(wake.trailingCommand || 'Listening...');
          resetSilenceTimer();
        }
        return;
      }

      if (segmentFinal) {
        const cleanedFinal = matchWakeWord(segmentFinal).matched
          ? matchWakeWord(segmentFinal).trailingCommand
          : segmentFinal;
        if (cleanedFinal) {
          wakeCommandBufferRef.current = `${wakeCommandBufferRef.current} ${cleanedFinal}`.trim();
        }
      }

      const previewText = `${wakeCommandBufferRef.current} ${segmentInterim}`.trim();
      setInterimTranscript(previewText || 'Listening...');
      resetSilenceTimer();
    };

    recognition.onerror = (ev) => {
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        disposed = true;
      }
    };

    recognition.onend = () => {
      if (!disposed) {
        setTimeout(() => {
          if (!disposed) {
            try {
              recognition.start();
            } catch {
              // Ignore rapid restart collision
            }
          }
        }, 300);
      }
    };

    wakeRecognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      // Ignore start race
    }

    return () => {
      disposed = true;
      if (wakeSilenceTimerRef.current) {
        clearTimeout(wakeSilenceTimerRef.current);
        wakeSilenceTimerRef.current = null;
      }
      try {
        recognition.onend = null;
        recognition.abort();
      } catch {
        // Ignore
      }
      if (wakeRecognitionRef.current === recognition) {
        wakeRecognitionRef.current = null;
      }
    };
  }, [
    currentDialect.speechLang,
    isOnline,
    isSending,
    permissions.microphone,
    preferences.dialect,
    pttActive,
    speakingMessageId,
    wakeWordEnabled,
  ]);

  const cycleCameraMode = () => {
    setStageMode((curr) => (curr === 'off' ? 'robot' : curr === 'robot' ? 'webcam' : 'off'));
  };

  const downloadHtml = (title: string, html: string) => {
    const safeName =
      title
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'aya-project';
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-dvh w-full bg-[#0B0E14] text-[#F1F5F9] flex flex-col overflow-hidden">
      {/* Top Bar Contract: Single Row, 3 Clean Zones */}
      <header className="h-14 shrink-0 border-b border-white/[0.08] bg-[#0B0E14]/95 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4 z-30">
        {/* Zone 1: Brand Title + Mobile Menu */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle history sidebar"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            AYA
          </span>
        </div>

        {/* Zone 2: Concise Dialect + Stage + Settings Controls */}
        <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto no-scrollbar">
          <label className="sr-only" htmlFor="dialect-select">
            Language and Dialect
          </label>
          <select
            id="dialect-select"
            value={preferences.dialect}
            onChange={(e) =>
              updatePreferences({ ...preferences, dialect: e.target.value as DialectCode })
            }
            className="bg-[#131722] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:outline-none focus:border-sky-400 cursor-pointer whitespace-nowrap"
          >
            {DIALECT_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.labelNative}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={cycleCameraMode}
            title={
              stageMode === 'off'
                ? 'Show Robot Avatar'
                : stageMode === 'robot'
                ? 'Switch to Live Camera'
                : 'Turn Off Camera/Avatar'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              stageMode !== 'off'
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-[#131722] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            {stageMode === 'webcam' ? (
              <Camera className="w-3.5 h-3.5" />
            ) : stageMode === 'robot' ? (
              <Bot className="w-3.5 h-3.5" />
            ) : (
              <CameraOff className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {stageMode === 'webcam' ? 'Camera' : stageMode === 'robot' ? 'Robot' : 'Stage Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleWakeWord}
            title={
              wakeWordEnabled
                ? 'Always-Listening Wake Word ("أوكيه إيه آي" / "OK AYA") is On'
                : 'Enable Hands-Free Wake Word ("أوكيه إيه آي" / "OK AYA")'
            }
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              wakeWordCapturing
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : wakeWordEnabled && permissions.microphone === 'granted'
                ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
                : 'bg-[#131722] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Ear className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {wakeWordCapturing ? 'Listening...' : wakeWordEnabled ? 'OK AYA On' : 'OK AYA Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleFlashlight()}
            title={flashlightState.active ? 'Turn Off Flashlight' : 'Turn On Flashlight'}
            aria-label="Toggle Flashlight"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              flashlightState.active
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-[#131722] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Flashlight className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {flashlightState.active ? 'Light On' : 'Light'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Settings"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-[#131722] border border-white/10 text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>

        {/* Zone 3: Strictly Optional Google Sign-In / Account */}
        <div className="flex items-center shrink-0">
          {user ? (
            <div className="flex items-center gap-2">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full border border-white/15 object-cover"
                />
              ) : (
                <div className="w-7 h-7 rounded-full bg-sky-500/20 text-sky-300 flex items-center justify-center text-xs font-semibold">
                  {(user.displayName || 'U')[0]}
                </div>
              )}
              <span className="hidden md:inline text-xs font-medium text-slate-200 max-w-[110px] truncate">
                {user.displayName || user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              title="Sign in with Google (اختياري — جميع الميزات تعمل مباشرة بدون تسجيل دخول)"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#131722] hover:bg-white/[0.08] border border-white/15 text-slate-200 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span>Sign in with Google</span>
              <span className="hidden sm:inline text-[11px] text-slate-400">(اختياري)</span>
            </button>
          )}
        </div>
      </header>

      {/* Offline Status Banner */}
      {!isOnline && (
        <div
          dir="rtl"
          className="shrink-0 bg-amber-500/15 border-b border-amber-400/30 px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs text-amber-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              وضع عدم الاتصال بالإنترنت: الكتابة النصية، بياناتك المحفوظة، الألعاب المحلية، والتشغيل الصوتي تعمل بدون نت (الذكاء الحي والمايك يحتاجان إنترنت).
            </span>
          </div>
        </div>
      )}

      {/* One-Click Permissions Prompt Bar (shown when any permission still needs user grant) */}
      {!permissionBannerDismissed &&
        (permissions.microphone === 'prompt' ||
          permissions.camera === 'prompt' ||
          permissions.notifications === 'prompt' ||
          permissions.geolocation === 'prompt') && (
          <div className="shrink-0 bg-[#131722] border-b border-white/[0.08] px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-300 min-w-0">
              <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="truncate">
                Enable microphone, camera, notifications, and location for full AYA features.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleRequestAllPermissions()}
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Allow All Permissions
              </button>
              <button
                type="button"
                onClick={() => setPermissionBannerDismissed(true)}
                aria-label="Dismiss permission banner"
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

      {/* Main Workspace Container */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* Desktop & Mobile Sidebar (History + Saved Projects) */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          />
        )}
        <aside
          className={`${
            sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          } fixed lg:static inset-y-0 left-0 z-40 w-64 shrink-0 bg-[#0E121B] border-r border-white/[0.08] flex flex-col transition-transform duration-200`}
        >
          <div className="p-3 border-b border-white/[0.08] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleNewChat}
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-400/30 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-5">
            <div>
              <p className="text-[11px] font-medium text-slate-500 px-2 mb-2">Conversations</p>
              {sessions.length === 0 ? (
                <p className="text-xs text-slate-400 px-2 leading-relaxed">
                  {user
                    ? 'No saved chats yet.'
                    : 'الموقع مفتوح ويعمل مباشرة للجميع بدون تسجيل دخول — المحادثات تُحفظ محلياً (وتسجيل Google اختياري للمزامنة).'}
                </p>
              ) : (
                <ul className="space-y-1">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectSession(s)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') handleSelectSession(s);
                        }}
                        className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs cursor-pointer transition-colors ${
                          activeChatId === s.id
                            ? 'bg-white/[0.08] text-white'
                            : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                        }`}
                      >
                        <span className="truncate">{s.title}</span>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteSession(s.id, e)}
                          aria-label="Delete chat"
                          className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-500 hover:text-rose-400 transition-opacity cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {!user && sessions.length > 0 && (
                <p className="text-[11px] text-slate-500 px-2 mt-2 leading-relaxed">
                  محفوظ محلياً · Sign in with Google اختياري للمزامنة فقط.
                </p>
              )}
            </div>

            {projects.length > 0 && (
              <div>
                <p className="text-[11px] font-medium text-slate-500 px-2 mb-2">Built Projects</p>
                <ul className="space-y-1">
                  {projects.slice(0, 8).map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewProject(p);
                          setSidebarOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/[0.04] hover:text-white transition-colors text-left cursor-pointer"
                      >
                        <span className="truncate">{p.title}</span>
                        <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="p-3 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => void handleShareSite()}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-slate-200 border border-white/10 text-xs font-medium transition-colors cursor-pointer"
            >
              {shareCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">تم نسخ رابط الموقع</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>مشاركة الموقع للجميع</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Center Interactive Column */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Scrollable Body (Stage + Task Workspace + Chat Thread) */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {activeTab === 'chat' ? (
              <AgentStage
                ref={stageRef}
                stageMode={stageMode}
                robotConfig={preferences.robotConfig}
                mood={robotMood}
                outOfControl={preferences.outOfControlMode}
                dialect={preferences.dialect}
                isBusy={isSending}
                onChangeStageMode={setStageMode}
                onChangeRobotConfig={(robotConfig) =>
                  updatePreferences({ ...preferences, robotConfig })
                }
                onListeningChange={(listening) => {
                  setPttActive(listening);
                  setRobotMood(listening ? 'listening' : 'idle');
                }}
                onInterimText={setInterimTranscript}
                onSendTranscript={(text) => void sendMessage(text, true)}
                onError={(msg) => setErrorBanner(msg)}
                interimTranscript={interimTranscript}
              />
            ) : activeTab === 'task' ? (
              <TaskWorkspace
                tasks={tasks}
                projects={projects}
                onQuickPrompt={(prompt) => void sendMessage(prompt, false)}
                onCreateTimer={(title, secs) => void handleCreateTimer(title, secs)}
                onToggleTaskStatus={(t) => void handleToggleTaskStatus(t)}
                onDeleteTask={(id) => void handleDeleteTask(id)}
                onOpenProject={(proj) => setPreviewProject(proj)}
                onDeleteProject={(id) => void handleDeleteProject(id)}
              />
            ) : (
              <HardTasksWorkspace
                projects={projects}
                onLaunchHeavyBuild={(prompt) => void sendMessage(prompt, false)}
                onOpenProject={(proj) => setPreviewProject(proj)}
              />
            )}

            {/* Chat Conversation Feed */}
            <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
              {errorBanner && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200">
                  <span>{errorBanner}</span>
                  <button
                    type="button"
                    onClick={() => setErrorBanner(null)}
                    className="text-rose-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {messages.length === 0 ? (
                <div
                  dir={currentDialect.dir}
                  className="py-6 text-center space-y-4 max-w-xl mx-auto"
                >
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-white">
                    {currentDialect.sampleGreeting}
                  </h1>
                  <p className="text-sm text-slate-400">
                    {activeTab === 'hard'
                      ? 'Deep architecture mode for Three.js 3D worlds, Battle-Royale shooters, physics sandboxes, and complex systems.'
                      : activeTab === 'task'
                      ? 'Instruct AYA to build mini-games, generate downloadable websites, set timers, or automate tasks.'
                      : 'Hold the mic or say "أوكيه إيه آي" / "OK AYA" hands-free, generate images, check weather, or read Gmail & Docs.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1" dir="ltr">
                    {(activeTab === 'hard'
                      ? [
                          'Build a 3D Three.js Voxel Sandbox with block placing',
                          'Create a 2.5D Battle-Royale shooter with storm & AI bots',
                          'Build an interactive 3D Solar System & Orbital Physics Sim',
                        ]
                      : [
                          'ممكن نلعب وياي لعبة',
                          'Build a Neon Snake mini-game',
                          'What is the weather in my location?',
                          'Summarize my recent Gmail & Google Docs',
                        ]
                    ).map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => void sendMessage(starter, false)}
                        className="px-3.5 py-2 rounded-xl bg-[#131722] hover:bg-[#192030] border border-white/10 text-xs text-slate-200 transition-colors cursor-pointer"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isAgent = msg.role === 'agent';
                  const isSpeakingThis = speakingMessageId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      {!isUser && (
                        <div className="flex items-center gap-2 mb-1.5 text-xs text-slate-400 px-1">
                          <span
                            className={`font-semibold ${
                              isAgent ? 'text-amber-300' : 'text-sky-300'
                            }`}
                          >
                            {msg.agentName || 'AYA'}
                          </span>
                          {msg.agentRole && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{msg.agentRole}</span>
                            </>
                          )}
                        </div>
                      )}

                      <div
                        dir={currentDialect.dir}
                        className={`max-w-[90%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                          isUser
                            ? 'bg-sky-500 text-slate-950 font-medium'
                            : isAgent
                            ? 'bg-[#181C28] border border-amber-400/25 text-slate-100'
                            : 'bg-[#131722] border border-white/[0.08] text-slate-100'
                        }`}
                      >
                        {msg.content}

                        {msg.gameSuggestions && (
                          <div dir="rtl" className="mt-3 pt-3 border-t border-white/10 space-y-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-orange-300 flex items-center gap-1.5">
                                <Gamepad2 className="w-4 h-4" />
                                <span>اختر لعبة 1 ضد 1 (أنت ضد آية فقط)</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => setGameSetIndex((i) => i + 1)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-slate-200 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>تغيير الخيارات</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {GAME_SUGGESTION_SETS[gameSetIndex % GAME_SUGGESTION_SETS.length].map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() =>
                                    handleLaunchGameFromPicker({
                                      id: `${g.id}_${Date.now()}`,
                                      themeTitle:
                                        preferences.dialect === 'en-US' ? g.titleEn : g.titleAr,
                                      engineType: g.engineType,
                                      isExternalNotice: g.isExternalNotice,
                                    })
                                  }
                                  className="text-right p-2.5 rounded-xl bg-[#0B0E14] border border-white/10 hover:border-orange-400/60 transition-colors cursor-pointer"
                                >
                                  <p className="text-xs font-semibold text-white">
                                    {preferences.dialect === 'en-US' ? g.titleEn : g.titleAr}
                                  </p>
                                  <p className="text-[11px] text-slate-400 mt-0.5">
                                    {preferences.dialect === 'en-US' ? g.subtitleEn : g.subtitleAr}
                                  </p>
                                </button>
                              ))}
                            </div>

                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const raw = (customGameInputs[msg.id] || '').trim();
                                if (!raw) return;
                                setCustomGameInputs((prev) => ({ ...prev, [msg.id]: '' }));
                                const resolved = resolveCustomGameFromText(raw, true);
                                if (resolved) {
                                  handleLaunchGameFromPicker(resolved);
                                }
                              }}
                              className="flex items-center gap-2 pt-1"
                            >
                              <input
                                type="text"
                                value={customGameInputs[msg.id] || ''}
                                onChange={(e) =>
                                  setCustomGameInputs((prev) => ({
                                    ...prev,
                                    [msg.id]: e.target.value,
                                  }))
                                }
                                placeholder="ألصق رابط لعبة (Google Play/موقع) أو اكتب اسمها لتحويلها كموقع..."
                                className="flex-1 min-w-0 h-11 rounded-lg bg-[#0B0E14] border border-white/10 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400/60"
                              />
                              <button
                                type="submit"
                                className="px-3 h-11 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                حوّل والعب 1v1
                              </button>
                            </form>
                          </div>
                        )}

                        {msg.launchedGame && (
                          <div dir="rtl" className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                            <span className="text-xs text-orange-300 font-medium">
                              {msg.launchedGame.themeTitle}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const spec = msg.launchedGame!;
                                if (spec.conversionQuery && !spec.browserHtml) {
                                  void convertAndOpenGame(spec, msg.id);
                                } else {
                                  setPreviewProject(null);
                                  setActiveGame(spec);
                                }
                              }}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-semibold cursor-pointer"
                            >
                              <Gamepad2 className="w-3.5 h-3.5" />
                              <span>افتح موقع اللعبة</span>
                            </button>
                          </div>
                        )}

                        {msg.generatedImageUrl && (
                          <div dir="ltr" className="mt-3 space-y-2.5">
                            <img
                              src={msg.generatedImageUrl}
                              alt={msg.generatedImageTitle || 'Generated Artwork'}
                              className="w-full max-h-80 object-contain rounded-xl border border-white/10 bg-[#0B0E14]"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <span className="text-xs font-medium text-fuchsia-300">
                                {msg.generatedImageTitle || 'AI Generated Image'}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadDataUrlAsPng(
                                      msg.generatedImageTitle || 'aya-image',
                                      msg.generatedImageUrl!
                                    )
                                  }
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download PNG</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadSvgDataUrl(
                                      msg.generatedImageTitle || 'aya-image',
                                      msg.generatedImageUrl!
                                    )
                                  }
                                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>SVG</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        {msg.generatedHtml && (
                          <div
                            dir="ltr"
                            className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="text-xs font-medium text-sky-300">
                              {msg.generatedTitle || 'Generated Web App'}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveGame(null);
                                  setPreviewProject({
                                    title: msg.generatedTitle || 'AYA Creation',
                                    category: 'website',
                                    html: msg.generatedHtml!,
                                    prompt: '',
                                  });
                                }}
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>Live Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadHtml(msg.generatedTitle || 'aya-app', msg.generatedHtml!)
                                }
                                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Speaker Read-Aloud TTS Icon on Every AI Response Bubble */}
                      {!isUser && (
                        <div className="mt-1.5 px-1 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSpeakMessage(msg.id, msg.speakText || msg.content)}
                            title={isSpeakingThis ? 'Stop reading aloud' : 'Read aloud'}
                            aria-label={isSpeakingThis ? 'Stop reading aloud' : 'Read aloud'}
                            className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                              isSpeakingThis
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                            }`}
                          >
                            {isSpeakingThis ? (
                              <>
                                <Square className="w-3.5 h-3.5 fill-current" />
                                <span>Stop</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>Listen</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {isSending && (
                <div className="flex items-center gap-2.5 text-xs text-slate-400 px-1">
                  <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
                  <span>
                    AYA{activeSecondAgent ? ` & ${activeSecondAgent.name}` : ''} thinking...
                  </span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          </div>

          {/* Chat Input Composer + Push-to-Talk + Add AI Agent */}
          <div className="shrink-0 border-t border-white/[0.08] bg-[#0E121B] px-3 sm:px-6 py-2.5">
            <div className="max-w-3xl mx-auto space-y-2">
              {(interimTranscript && stageMode === 'off') || wakeWordCapturing ? (
                <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-xs text-emerald-200">
                  {wakeWordCapturing ? 'OK AYA Listening: ' : 'Listening: '}
                  {interimTranscript || '...'}
                </div>
              ) : null}

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAgentModalOpen(true)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      activeSecondAgent
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>
                      {activeSecondAgent
                        ? `Co-Pilot: ${activeSecondAgent.name}`
                        : 'Add AI Agent'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setImageMode((v) => !v)}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                      imageMode
                        ? 'bg-fuchsia-500/15 border-fuchsia-400/40 text-fuchsia-300'
                        : 'bg-white/[0.04] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>{imageMode ? 'Image Mode: ON' : 'Image Mode'}</span>
                  </button>
                </div>

                {previewProject && (
                  <button
                    type="button"
                    onClick={() => setPreviewProject({ ...previewProject })}
                    className="lg:hidden flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-sky-500/15 text-sky-300 border border-sky-400/30 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Preview</span>
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendMessage(inputText, false);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  dir={currentDialect.dir}
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  placeholder={
                    imageMode
                      ? 'Describe the artwork or image you want AYA to generate...'
                      : activeTab === 'hard'
                      ? 'Describe a 3D Three.js simulator, Battle-Royale arena, or complex app...'
                      : activeTab === 'task'
                      ? 'Ask AYA to build a website, game, or timer...'
                      : 'Message AYA, hold mic, or say "أوكيه إيه آي" / "OK AYA"...'
                  }
                  className="flex-1 min-w-0 h-11 rounded-xl bg-[#131722] border border-white/10 px-4 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
                />

                <PushToTalkButton
                  dialect={preferences.dialect}
                  disabled={isSending}
                  size="compact"
                  onListeningChange={(listening) => {
                    setPttActive(listening);
                    setRobotMood(listening ? 'listening' : 'idle');
                  }}
                  onInterimText={setInterimTranscript}
                  onSendTranscript={(text) => void sendMessage(text, true)}
                  onError={(msg) => setErrorBanner(msg)}
                />

                <button
                  type="submit"
                  disabled={isSending || !inputText.trim()}
                  aria-label="Send message"
                  className="min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </main>

        {/* Split-Screen 1v1 Game Arena OR Live Website & Mini-Game Preview Panel */}
        {activeGame ? (
          <div className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[46%] lg:min-w-[420px] shrink-0">
            <AyaGameArena
              game={activeGame}
              dialect={preferences.dialect}
              outOfControl={preferences.outOfControlMode}
              onChangeGame={(next) => setActiveGame(next)}
              onConvertNewGame={(query) => {
                const spec = resolveCustomGameFromText(query, true);
                if (spec) {
                  void convertAndOpenGame(spec);
                }
              }}
              onReactionMessage={(reactionText, shouldSpeak) => {
                if (shouldSpeak) {
                  speakText({
                    text: reactionText,
                    dialect: preferences.dialect,
                    voiceProfile: preferences.voiceProfile,
                    rate: preferences.speechRate,
                    pitch: preferences.speechPitch,
                    onStart: () => setRobotMood('speaking'),
                    onEnd: () => setRobotMood('idle'),
                  });
                }
              }}
              onSendChatInGame={(text) => void sendMessage(text, false)}
              onClose={() => setActiveGame(null)}
            />
          </div>
        ) : (
          previewProject && (
            <div className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[46%] lg:min-w-[420px] shrink-0">
              <LivePreviewPanel
                project={previewProject}
                canSaveToCloud
                onSaveProject={handleSaveProject}
                onClose={() => setPreviewProject(null)}
              />
            </div>
          )
        )}
      </div>

      {/* Bottom Navigation ("محادثة" / Chat, "مهمة" / Task, & "المهام الصعبة" / Hard) */}
      <nav
        aria-label="Primary Bottom Navigation"
        className="h-14 shrink-0 border-t border-white/[0.08] bg-[#0B0E14]/95 backdrop-blur-md grid grid-cols-3 items-center z-30"
      >
        <button
          type="button"
          onClick={() => setActiveTab('chat')}
          className={`h-full flex items-center justify-center gap-1.5 px-2 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'chat'
              ? 'text-sky-400 bg-sky-500/[0.06]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <MessageSquare className="w-4 h-4 shrink-0" />
          <span>محادثة</span>
          <span className="hidden sm:inline text-xs opacity-75">Chat</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('task')}
          className={`h-full flex items-center justify-center gap-1.5 px-2 text-xs sm:text-sm font-medium border-l border-white/[0.06] whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'task'
              ? 'text-sky-400 bg-sky-500/[0.06]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <CheckSquare className="w-4 h-4 shrink-0" />
          <span>مهمة</span>
          <span className="hidden sm:inline text-xs opacity-75">Task</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('hard')}
          className={`h-full flex items-center justify-center gap-1.5 px-2 text-xs sm:text-sm font-medium border-l border-white/[0.06] whitespace-nowrap transition-colors cursor-pointer ${
            activeTab === 'hard'
              ? 'text-sky-400 bg-sky-500/[0.06]'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Cpu className="w-4 h-4 shrink-0" />
          <span>المهام الصعبة</span>
          <span className="hidden sm:inline text-xs opacity-75">Hard</span>
        </button>
      </nav>

      {/* Screen-Light Flashlight Fallback Overlay */}
      {flashlightState.active && flashlightState.mode === 'screen' && (
        <div
          className="fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center p-6"
          role="dialog"
          aria-label="Screen Flashlight"
        >
          <button
            type="button"
            onClick={() => void handleToggleFlashlight(false)}
            className="px-6 py-3 rounded-xl bg-slate-950 text-white text-sm font-semibold shadow-xl hover:bg-slate-800 transition-colors cursor-pointer"
          >
            Turn Off Screen Light
          </button>
        </div>
      )}

      {/* Modals */}
      <SettingsModal
        open={settingsOpen}
        preferences={preferences}
        permissions={permissions}
        workspaceConnected={workspaceConnected}
        offlineDownloadedAt={offlineDownloadedAt}
        isDownloadingOffline={isDownloadingOffline}
        onDownloadOffline={handleDownloadOffline}
        onShareSite={handleShareSite}
        onRequestAllPermissions={handleRequestAllPermissions}
        onAuthorizeWorkspace={handleAuthorizeWorkspace}
        onChange={updatePreferences}
        onClose={() => setSettingsOpen(false)}
      />

      <AgentCollaboratorModal
        open={agentModalOpen}
        activeAgent={activeSecondAgent}
        onSelectAgent={setActiveSecondAgent}
        onClose={() => setAgentModalOpen(false)}
      />
    </div>
  );
}
