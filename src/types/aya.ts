export type DialectCode = 'ar-EG' | 'ckb-IQ' | 'ar-IQ' | 'ar-SA' | 'en-US' | 'es-ES';

export type VoiceProfileId = 'playful' | 'warm' | 'crisp' | 'deep';

export type RobotColorId = 'orange' | 'cyan' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate';
export type RobotEyeStyle = 'round' | 'kawaii' | 'visor' | 'starry' | 'chill';
export type RobotAccessory = 'none' | 'cat-ears' | 'crown' | 'headphones' | 'halo' | 'glasses';

export type AgentStageMode = 'off' | 'robot' | 'webcam';
export type AppTab = 'chat' | 'task' | 'hard';
export type RobotMood = 'idle' | 'listening' | 'thinking' | 'speaking';

export type GameEngineType =
  | 'browser-converted'
  | 'battle-royale'
  | 'tictactoe'
  | 'air-hockey'
  | 'reflex-duel'
  | 'tank-duel'
  | 'penalty-duel'
  | 'space-duel'
  | 'rps-blitz';

export interface ActiveGameSpec {
  id: string;
  themeTitle: string;
  engineType: GameEngineType;
  fallbackEngine?: Exclude<GameEngineType, 'browser-converted'>;
  browserHtml?: string;
  conversionQuery?: string;
  sourceUrl?: string;
  isConverting?: boolean;
  isExternalNotice?: boolean;
  sourceNote?: string;
}

export interface RobotConfig {
  color: RobotColorId;
  eyeStyle: RobotEyeStyle;
  accessory: RobotAccessory;
}

export interface UserPreferences {
  dialect: DialectCode;
  voiceProfile: VoiceProfileId;
  autoSpeak: boolean;
  speechRate: number;
  speechPitch: number;
  customInstructions: string;
  outOfControlMode: boolean;
  robotConfig: RobotConfig;
}

export interface DialectOption {
  code: DialectCode;
  labelNative: string;
  labelEn: string;
  dir: 'rtl' | 'ltr';
  speechLang: string;
  ttsLangFallbacks: string[];
  sampleGreeting: string;
}

export const DIALECT_OPTIONS: DialectOption[] = [
  {
    code: 'ar-EG',
    labelNative: 'مصري عربي',
    labelEn: 'Egyptian Arabic',
    dir: 'rtl',
    speechLang: 'ar-EG',
    ttsLangFallbacks: ['ar-EG', 'ar-SA', 'ar'],
    sampleGreeting: 'أهلاً بيك! أنا آية، تحب نعمل إيه النهاردة؟',
  },
  {
    code: 'ckb-IQ',
    labelNative: 'عراقي كردي',
    labelEn: 'Iraqi Kurdish',
    dir: 'rtl',
    speechLang: 'ckb-IQ',
    ttsLangFallbacks: ['ckb-IQ', 'ku', 'ar-IQ', 'ar'],
    sampleGreeting: 'سڵاو! من ئایام، چۆن دەتوانم یارمەتیت بدەم؟',
  },
  {
    code: 'ar-IQ',
    labelNative: 'عراقي عربي',
    labelEn: 'Iraqi Arabic',
    dir: 'rtl',
    speechLang: 'ar-IQ',
    ttsLangFallbacks: ['ar-IQ', 'ar-SA', 'ar'],
    sampleGreeting: 'هلا بيك! أني آية، شلون أقدر أساعدك اليوم؟',
  },
  {
    code: 'ar-SA',
    labelNative: 'سعودي عربي',
    labelEn: 'Saudi Arabic',
    dir: 'rtl',
    speechLang: 'ar-SA',
    ttsLangFallbacks: ['ar-SA', 'ar-EG', 'ar'],
    sampleGreeting: 'هلا والله! أنا آية، أبشر باللي تبيه اليوم.',
  },
  {
    code: 'en-US',
    labelNative: 'أمريكي · English',
    labelEn: 'American English',
    dir: 'ltr',
    speechLang: 'en-US',
    ttsLangFallbacks: ['en-US', 'en-GB', 'en'],
    sampleGreeting: 'Hey! I am AYA. What should we explore or build today?',
  },
  {
    code: 'es-ES',
    labelNative: 'إسباني · Español',
    labelEn: 'Spanish',
    dir: 'ltr',
    speechLang: 'es-ES',
    ttsLangFallbacks: ['es-ES', 'es-MX', 'es'],
    sampleGreeting: '¡Hola! Soy AYA. ¿Qué quieres crear o conversar hoy?',
  },
];

export interface VoiceProfileOption {
  id: VoiceProfileId;
  label: string;
  description: string;
  defaultPitch: number;
  defaultRate: number;
}

export const VOICE_PROFILES: VoiceProfileOption[] = [
  {
    id: 'playful',
    label: 'Playful Kid-Like',
    description: 'Friendly, energetic, child-like playful voice',
    defaultPitch: 1.32,
    defaultRate: 1.06,
  },
  {
    id: 'warm',
    label: 'Warm Companion',
    description: 'Natural, gentle, expressive everyday tone',
    defaultPitch: 1.06,
    defaultRate: 0.98,
  },
  {
    id: 'crisp',
    label: 'Crisp Studio',
    description: 'Clear, articulate, focused assistant voice',
    defaultPitch: 1.0,
    defaultRate: 1.05,
  },
  {
    id: 'deep',
    label: 'Calm Narrator',
    description: 'Steady, deeper grounded vocal register',
    defaultPitch: 0.8,
    defaultRate: 0.94,
  },
];

export interface SpecialistAgent {
  id: string;
  name: string;
  specialty: string;
  persona: string;
  accentHex: string;
}

export const SPECIALIST_AGENTS: SpecialistAgent[] = [
  {
    id: 'nova-architect',
    name: 'Nova',
    specialty: 'UI & Frontend Architect',
    persona: 'Sharp frontend engineer focused on layout craft, interaction polish, accessibility, and clean runnable HTML/CSS/JS.',
    accentHex: '#F59E0B',
  },
  {
    id: 'kairo-game',
    name: 'Kairo',
    specialty: 'Mini-Game & Physics Designer',
    persona: 'Playful game designer who makes games juicy with tight controls, score loops, sound/particle feedback, and zero dead states.',
    accentHex: '#10B981',
  },
  {
    id: 'zara-linguist',
    name: 'Zara',
    specialty: 'Dialect & Cultural Coach',
    persona: 'Multilingual specialist fluent in Egyptian, Iraqi, Saudi Arabic, Kurdish Sorani, English, and Spanish nuances.',
    accentHex: '#EC4899',
  },
  {
    id: 'atlas-automator',
    name: 'Atlas',
    specialty: 'Workflow & Systems Strategist',
    persona: 'Structured planner who breaks complex goals into clear checklists, timers, and practical step-by-step automations.',
    accentHex: '#8B5CF6',
  },
];

export interface ChatMessage {
  id: string;
  role: 'user' | 'aya' | 'agent';
  agentName?: string;
  agentRole?: string;
  content: string;
  speakText?: string;
  generatedHtml?: string;
  generatedTitle?: string;
  generatedImageUrl?: string;
  generatedImageTitle?: string;
  gameSuggestions?: boolean;
  launchedGame?: ActiveGameSpec;
  createdAtMs: number;
}

export interface ChatSession {
  id: string;
  title: string;
  mode: AppTab;
  dialect: DialectCode;
  activeSecondAgent?: string;
  updatedAtMs: number;
}

export interface GeneratedProject {
  id: string;
  title: string;
  category: 'website' | 'game' | 'tool';
  html: string;
  prompt: string;
  updatedAtMs: number;
}

export interface WorkspaceTask {
  id: string;
  title: string;
  type: 'timer' | 'automation' | 'build' | 'note';
  status: 'active' | 'completed' | 'paused';
  durationSeconds?: number;
  endTimeMs?: number;
  details?: string;
  updatedAtMs: number;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  dialect: 'ar-IQ',
  voiceProfile: 'playful',
  autoSpeak: true,
  speechRate: 1.05,
  speechPitch: 1.28,
  customInstructions: '',
  outOfControlMode: false,
  robotConfig: {
    color: 'orange',
    eyeStyle: 'kawaii',
    accessory: 'headphones',
  },
};
