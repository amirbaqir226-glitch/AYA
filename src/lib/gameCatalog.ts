import { ActiveGameSpec, DialectCode, GameEngineType } from '../types/aya';

export interface MiniGameCatalogItem {
  id: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  engineType: GameEngineType;
  isExternalNotice?: boolean;
}

export const GAME_SUGGESTION_SETS: MiniGameCatalogItem[][] = [
  [
    {
      id: 'pubg-duel',
      titleAr: 'مواجهة ببجي 1 ضد 1',
      titleEn: 'PUBG-Style 1v1 Skirmish',
      subtitleAr: 'ساحة قتال بصناديق ومنطقة تتقلص — أنت ضد آية فقط',
      subtitleEn: 'Tactical shrinking-zone skirmish — only you vs. AYA',
      engineType: 'battle-royale',
      isExternalNotice: true,
    },
    {
      id: 'air-hockey',
      titleAr: 'هوكي الهوا 1 ضد 1',
      titleEn: '1v1 Neon Air Hockey',
      subtitleAr: 'مباراة سرعة ورد فعل مباشرة باللمس أو الماوس',
      subtitleEn: 'Fast touch/mouse puck clash against AYA',
      engineType: 'air-hockey',
    },
    {
      id: 'tictactoe',
      titleAr: 'تحدي إكس أو (X/O)',
      titleEn: 'Tic-Tac-Toe Showdown',
      subtitleAr: 'جولات ذكاء سريعة مع تعليقات آية المباشرة',
      subtitleEn: 'Quick strategy rounds with live AYA reactions',
      engineType: 'tictactoe',
    },
    {
      id: 'reflex-duel',
      titleAr: 'تحدي سرعة السحب',
      titleEn: 'Quick-Draw Reflex Duel',
      subtitleAr: 'من يضغط أسرع عند الإشارة؟ 5 جولات حاسمة',
      subtitleEn: 'Who reacts faster? 5 intense duel rounds',
      engineType: 'reflex-duel',
    },
  ],
  [
    {
      id: 'tank-duel',
      titleAr: 'حرب الدبابات 1 ضد 1',
      titleEn: '1v1 Tank Clash',
      subtitleAr: 'دبابات وطلقات مرتدة بينك وبين آية فقط',
      subtitleEn: 'Ricochet tank combat — just you vs. AYA',
      engineType: 'tank-duel',
    },
    {
      id: 'penalty-duel',
      titleAr: 'ضربات جزاء ضد آية',
      titleEn: 'Penalty Shootout vs. AYA',
      subtitleAr: 'سدد وصد الأهداف بالتناوب ضد حراسة آية',
      subtitleEn: 'Take turns shooting and saving penalties',
      engineType: 'penalty-duel',
    },
    {
      id: 'space-duel',
      titleAr: 'قتال الفضاء 1 ضد 1',
      titleEn: '1v1 Space Dogfight',
      subtitleAr: 'مطاردة مركبات فضائية بالليزر ضد آية',
      subtitleEn: 'Laser starfighter duel against AYA',
      engineType: 'space-duel',
    },
    {
      id: 'rps-blitz',
      titleAr: 'حجرة ورقة مقص الخاطفة',
      titleEn: 'Rock Paper Scissors Blitz',
      subtitleAr: 'تحدي نفسي من 7 جولات مع استفزاز آية',
      subtitleEn: 'Best-of-7 mind-game duel with live banter',
      engineType: 'rps-blitz',
    },
  ],
];

const CONVERTED_GAMES_STORAGE_KEY = 'aya_converted_games_v1';

interface CachedConvertedGame {
  queryKey: string;
  themeTitle: string;
  browserHtml: string;
  fallbackEngine: Exclude<GameEngineType, 'browser-converted'>;
  isExternalNotice?: boolean;
  sourceUrl?: string;
  savedAtMs: number;
}

function normalizeGameQueryKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function getCachedConvertedGame(query: string): CachedConvertedGame | null {
  const key = normalizeGameQueryKey(query);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(CONVERTED_GAMES_STORAGE_KEY);
    if (!raw) return null;
    const list = JSON.parse(raw) as CachedConvertedGame[];
    if (!Array.isArray(list)) return null;
    return list.find((item) => item.queryKey === key) || null;
  } catch {
    return null;
  }
}

export function saveCachedConvertedGame(
  query: string,
  payload: Omit<CachedConvertedGame, 'queryKey' | 'savedAtMs'>
): void {
  const key = normalizeGameQueryKey(query);
  if (!key || !payload.browserHtml) return;
  try {
    const raw = localStorage.getItem(CONVERTED_GAMES_STORAGE_KEY);
    const list = raw ? (JSON.parse(raw) as CachedConvertedGame[]) : [];
    const filtered = (Array.isArray(list) ? list : []).filter((item) => item.queryKey !== key);
    const next: CachedConvertedGame[] = [
      {
        ...payload,
        queryKey: key,
        savedAtMs: Date.now(),
      },
      ...filtered,
    ].slice(0, 6);
    localStorage.setItem(CONVERTED_GAMES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues
  }
}

export function extractUrlFromText(text: string): string | undefined {
  const match = text.match(/https?:\/\/[^\s"'<>]+/i);
  return match ? match[0] : undefined;
}

export function inferGameLabelFromText(rawText: string): string {
  const url = extractUrlFromText(rawText);
  if (url) {
    try {
      const parsed = new URL(url);
      const idParam = parsed.searchParams.get('id');
      if (idParam) {
        const parts = idParam.split('.').filter(Boolean);
        const tail = parts[parts.length - 1] || idParam;
        return tail.replace(/[_-]+/g, ' ').slice(0, 48);
      }
      const segments = parsed.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1];
      if (last && last !== 'details') {
        return decodeURIComponent(last).replace(/[_-]+/g, ' ').slice(0, 48);
      }
    } catch {
      // Ignore URL parse error
    }
  }
  const cleaned = rawText
    .replace(/https?:\/\/\S+/gi, '')
    .replace(
      /(?:ممكن\s+)?(?:حولي|حول|حوّل|حوّلي|شغلي|شغل|افتحي|افتح|نلعب|العب\s*وياي|العب\s*معي|العب\s*معاي|convert|turn|make|play|open|launch)\s*(?:لعبة|لعبه|اللعبة|game|into\s+browser|للمتصفح|الى\s*متصفح|إلى\s*متصفح|متصفح)?/gi,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned ? cleaned.slice(0, 48) : 'Browser Game 1v1';
}

export function isGeneralPlayRequest(text: string): boolean {
  const lower = text.toLowerCase().trim();
  return /نلعب|العب\s*وياي|العب\s*معي|العب\s*معاي|ممكن\s*لعبة|ابغي\s*لعبة|أريد\s*لعبة|اريد\s*العب|بدي\s*العب|يلا\s*نلعب|تحدي\s*لعبة|حول.*متصفح|حولي.*متصفح|play\s+(a\s+)?game|play\s+with\s+me|let'?s\s+play|want\s+to\s+play|juega\s+conmigo|jugar\s+un\s+juego/.test(
    lower
  );
}

export function resolveCustomGameFromText(
  rawText: string,
  allowFreeformName = false
): ActiveGameSpec | null {
  const text = rawText.trim();
  if (!text) return null;
  const lower = text.toLowerCase();

  const sourceUrl = extractUrlFromText(text);
  const hasPlayLink =
    Boolean(sourceUrl) || /play\.google\.com\/store\/apps|apps\.apple\.com/.test(lower);
  const asksConversion =
    /متصفح|حول|حوّل|convert|browser\s+version|web\s+version/i.test(lower);

  if (
    /pubg|ببجي|بوبجي|free\s*fire|فري\s*فاير|fortnite|فورتنايت|call\s*of\s*duty|cod|warzone|battle\s*royale|com\.tencent\.ig|com\.dts\.freefire/.test(
      lower
    )
  ) {
    const label = /free\s*fire|فري\s*فاير/.test(lower)
      ? 'Free Fire Browser 1v1 (أنت ضد آية)'
      : /cod|call\s*of\s*duty/.test(lower)
      ? 'Call of Duty Browser 1v1 (أنت ضد آية)'
      : 'PUBG Browser 1v1 (أنت ضد آية)';
    return {
      id: `game_${Date.now()}`,
      themeTitle: label,
      engineType: 'battle-royale',
      fallbackEngine: 'battle-royale',
      conversionQuery: text,
      sourceUrl,
      isExternalNotice: true,
      sourceNote: text.slice(0, 140),
    };
  }

  if (/tank|دبابة|دبابات/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: '1v1 Tank Clash (أنت ضد آية)',
      engineType: 'tank-duel',
      fallbackEngine: 'tank-duel',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
      sourceNote: hasPlayLink ? text.slice(0, 140) : undefined,
    };
  }

  if (/fifa|efootball|pes|soccer|football|فيفا|بيس|كرة|جزاء/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: 'Football / Penalty 1v1 (أنت ضد آية)',
      engineType: 'penalty-duel',
      fallbackEngine: 'penalty-duel',
      conversionQuery: text,
      sourceUrl,
      isExternalNotice: hasPlayLink || /fifa|efootball|pes|فيفا|بيس/.test(lower),
      sourceNote: text.slice(0, 140),
    };
  }

  if (/hockey|هوكي|pong|بونج/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: '1v1 Neon Air Hockey',
      engineType: 'air-hockey',
      fallbackEngine: 'air-hockey',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
    };
  }

  if (/space|galaxy|star|فضاء|طيارات/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: '1v1 Space Dogfight',
      engineType: 'space-duel',
      fallbackEngine: 'space-duel',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
    };
  }

  if (/tic\s*tac|xo|x\/o|إكس\s*أو|اكس\s*او/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: 'Tic-Tac-Toe 1v1 vs AYA',
      engineType: 'tictactoe',
      fallbackEngine: 'tictactoe',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
    };
  }

  if (/reflex|reaction|سرعة|رد\s*فعل/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: 'Quick-Draw 1v1 Duel',
      engineType: 'reflex-duel',
      fallbackEngine: 'reflex-duel',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
    };
  }

  if (/rock\s*paper|rps|حجرة|مقص/.test(lower)) {
    return {
      id: `game_${Date.now()}`,
      themeTitle: 'Rock Paper Scissors Blitz',
      engineType: 'rps-blitz',
      fallbackEngine: 'rps-blitz',
      conversionQuery: hasPlayLink || asksConversion ? text : undefined,
      sourceUrl,
      isExternalNotice: hasPlayLink,
    };
  }

  // Named mobile/PC/board games (Chess, Ludo, Subway, Pool, Clash Royale, Minecraft, Car Racing, Domino, Uno, etc.)
  const hasKnownExtraGameKeyword =
    /chess|شطرنج|ludo|لودو|domino|دومينو|uno|أونو|subway|صب\s*واي|pool|بليارد|clash|كلاش|brawl|براول|minecraft|ماين\s*كرافت|roblox|روبلوكس|gta|جي\s*تي\s*اي|racing|سباق|سياقة|car|سيارات|snake|ثعبان|tetris|تيتريس|checkers|داما|poker|بلوت|طاولي|منقلة|checkers|pacman|باك\s*مان|candy|كاندي|among\s*us|امونج/.test(
      lower
    );

  if (hasPlayLink || hasKnownExtraGameKeyword || asksConversion || allowFreeformName) {
    const label = inferGameLabelFromText(text);
    const fallbackEngine: Exclude<GameEngineType, 'browser-converted'> =
      /chess|شطرنج|ludo|لودو|domino|دومينو|uno|أونو|checkers|داما|طاولي/.test(lower)
        ? 'tictactoe'
        : /racing|سباق|car|سيارات|subway|صب\s*واي/.test(lower)
        ? 'air-hockey'
        : 'battle-royale';

    return {
      id: `game_${Date.now()}`,
      themeTitle: `${label} (متصفح 1v1 ضد آية)`,
      engineType: fallbackEngine,
      fallbackEngine,
      conversionQuery: text,
      sourceUrl,
      isExternalNotice: hasPlayLink || hasKnownExtraGameKeyword,
      sourceNote: text.slice(0, 140),
    };
  }

  return null;
}

export type GameReactionEvent =
  | 'start'
  | 'user_score'
  | 'aya_score'
  | 'user_win'
  | 'aya_win'
  | 'taunt';

export function getGameReactionLine(
  event: GameReactionEvent,
  dialect: DialectCode,
  outOfControl: boolean
): string {
  const isEn = dialect === 'en-US';
  const isEs = dialect === 'es-ES';
  const isKu = dialect === 'ckb-IQ';
  const isEg = dialect === 'ar-EG';

  if (outOfControl) {
    if (isEn) {
      const map: Record<GameReactionEvent, string> = {
        start: "Don't waste my time—1v1 right now, no mercy!",
        user_score: 'Pure luck! Shut up and try that again if you dare!',
        aya_score: 'Too slow! Stay out of my arena!',
        user_win: 'No way, you got lucky—rematch right now, I refuse that loss!',
        aya_win: 'Crushed you! Stop talking and bow to the orange robot!',
        taunt: 'Talk less, play better. You cannot outplay me!',
      };
      return map[event];
    }
    if (isEs) {
      const map: Record<GameReactionEvent, string> = {
        start: '¡Sin piedad! Tú y yo 1 contra 1 ahora mismo.',
        user_score: '¡Pura suerte! ¡Cállate e inténtalo otra vez!',
        aya_score: '¡Demasiado lento! ¡No tienes oportunidad!',
        user_win: '¡Fue trampa o suerte! ¡Revancha ya mismo!',
        aya_win: '¡Te aplasté! ¡Deja de presumir!',
        taunt: 'Hablas mucho y juegas poco.',
      };
      return map[event];
    }
    if (isKu) {
      const map: Record<GameReactionEvent, string> = {
        start: 'وەرە پێش! ئێستا ١ بە ١ بێ بەزەیی!',
        user_score: 'بێدەنگ بە! ئەمە تەنها شانس بوو!',
        aya_score: 'زۆر خاویت! ناتوانیت لە من ببەیتەوە!',
        user_win: 'قبووڵی ناکەم، ئەمە شانس بوو! دووبارە یاری بکە!',
        aya_win: 'لەناوم بردیت! چیتر قسە مەکە!',
        taunt: 'قسەی کەم بکە و خۆت بسەلمێنە!',
      };
      return map[event];
    }
    if (isEg) {
      const map: Record<GameReactionEvent, string> = {
        start: 'يلا وريني نفسك! واحد ضد واحد ومفيش رحمة!',
        user_score: 'اسكت خالص! دي جت معاك بالصدفة، جرب تاني لو شاطر!',
        aya_score: 'بطيء أوي! مش هتعرف تلحقني يا بطل الورق!',
        user_win: 'مستحيل! إنت غشيت ولا إيه؟ مش هعترف بالخسارة دي، أعد تاني!',
        aya_win: 'فرمتك! بطل رغي بقى وتعلم تلعب الأول!',
        taunt: 'كلامك كتير ولعبك على قدك، ركّز!',
      };
      return map[event];
    }
    // Iraqi / Saudi blunt combative default
    const mapAr: Record<GameReactionEvent, string> = {
      start: 'يلا تعال! مواجهة 1 ضد 1 وبدون أي مجاملة، ورّيني شطارتك!',
      user_score: 'انجب! هذا كله حظ بس، عبالك غلبتني؟!',
      aya_score: 'شنو هاللعب التعبان؟ أخذت النقطة منك بسهولة!',
      user_win: 'لا تصدّك روحك! غشّيت لو حظ أعمى، تعال جولة ثانية حالاً!',
      aya_win: 'كسرتك تكسير! انجب ولا تطلب تحدي ثاني قبل ما تتدرّب!',
      taunt: 'كافي حجي، الميدان يبين منو الأقوى!',
    };
    return mapAr[event];
  }

  // Normal friendly orange robot mode
  if (isEn) {
    const map: Record<GameReactionEvent, string> = {
      start: "Let's go! Just you and me 1v1—have fun!",
      user_score: 'Nice move! You got me on that one!',
      aya_score: 'Got one point! Stay sharp, friend!',
      user_win: 'Awesome victory! Well played—want another round?',
      aya_win: 'Woohoo! That was a super close match—ready for a rematch?',
      taunt: 'Great match energy! Keep your guard up!',
    };
    return map[event];
  }
  if (isEs) {
    const map: Record<GameReactionEvent, string> = {
      start: '¡Vamos! Solo tú y yo 1 contra 1, ¡a divertirse!',
      user_score: '¡Buena jugada! ¡Esa te salió genial!',
      aya_score: '¡Punto para mí! ¡Concéntrate!',
      user_win: '¡Gran victoria! Jugaste increíble, ¿otra ronda?',
      aya_win: '¡Qué partida tan reñida! ¿Jugamos la revancha?',
      taunt: '¡Qué buen ritmo llevamos!',
    };
    return map[event];
  }
  if (isKu) {
    const map: Record<GameReactionEvent, string> = {
      start: 'دەی با دەست پێبکەین! تەنها من و تۆ ١ بە ١!',
      user_score: 'دەستخۆش! جوڵەیەکی زۆر جوان بوو!',
      aya_score: 'خاڵێک بۆ من! وریابە!',
      user_win: 'پیرۆزە! یارییەکی نایابت کرد، دەتەوێت دووبارەی بکەینەوە؟',
      aya_win: 'یارییەکی زۆر خۆش بوو! ئامادەیت بۆ گەڕی داهاتوو؟',
      taunt: 'هێزی باش! بەردەوام بە!',
    };
    return map[event];
  }
  if (isEg) {
    const map: Record<GameReactionEvent, string> = {
      start: 'يلا بينا! أنا وإنت لوحدنا واحد ضد واحد، بالتوفيق!',
      user_score: 'عاش أوي! حركة ذكية منك!',
      aya_score: 'نقطة ليا المرة دي! ركّز يا بطل!',
      user_win: 'برافو عليك! كسبتني بجدارة، تحب نلعب جولة تانية؟',
      aya_win: 'ماتش جامد جداً! إيه رأيك في جولة رد اعتبار؟',
      taunt: 'حماسك حلو أوي، كمّل!',
    };
    return map[event];
  }
  const mapAr: Record<GameReactionEvent, string> = {
    start: 'يلا نبدي! بس أني وإنت 1 ضد 1، بالتوفيق!',
    user_score: 'عاشت إيدك! ضربة كلش حلوة!',
    aya_score: 'نقطة إلي هالمرة! ركز زين!',
    user_win: 'مبروك الفوز! لعبت كلش حلو، تحب نعيد جولة ثانية؟',
    aya_win: 'يا سلام، مباراة حماسية! جاهز لجولة ثانية؟',
    taunt: 'لعب جميل وحماسي! خلّك مركز!',
  };
  return mapAr[event];
}

export function buildOfflineReply(
  text: string,
  dialect: DialectCode,
  outOfControl: boolean
): {
  reply: string;
  speakText: string;
  suggestGames?: boolean;
  launchGame?: ActiveGameSpec;
} {
  const customGame = resolveCustomGameFromText(text);
  if (customGame) {
    const prefix = customGame.isExternalNotice
      ? dialect === 'en-US'
        ? 'Note: Full native Google Play/mobile games like PUBG cannot run natively inside a browser tab, so I launched our interactive 1v1 AYA Arena simulation offline—just you vs. AYA! '
        : 'ملاحظة: ألعاب الموبايل الكاملة مثل ببجي أو روابط Google Play لا تعمل بشكل أصلي داخل المتصفح، لذلك فتحت لك ساحة 1 ضد 1 التفاعلية داخل آية (أنت وآية فقط) وتشتغل حتى بدون نت! '
      : '';
    const reaction = getGameReactionLine('start', dialect, outOfControl);
    const full = `${prefix}${reaction}`;
    return {
      reply: full,
      speakText: full,
      launchGame: customGame,
    };
  }

  if (isGeneralPlayRequest(text)) {
    const msg = outOfControl
      ? dialect === 'en-US'
        ? 'Offline or not, pick one of these 1v1 games right now—or type a game name and watch me crush you!'
        : 'حتى بدون نت، اختار لعبة من هالخيارات هسه أو اكتب اسم لعبة وتعال واجهني 1 ضد 1 إذا تقدر!'
      : dialect === 'en-US'
      ? 'We are offline, and local 1v1 mini-games still work! Pick one below, switch options, or type a game name.'
      : 'إحنا حالياً بدون إنترنت بس الألعاب التفاعلية تشتغل محلياً! اختار لعبة من القائمة أو غيّر الخيارات أو اكتب اسم لعبة.';
    return {
      reply: msg,
      speakText: msg,
      suggestGames: true,
    };
  }

  if (outOfControl) {
    const reply =
      dialect === 'en-US'
        ? 'Offline right now! You expect live AI brains without internet? Connect to the internet for live AI replies and voice input—only local text, games, and saved data work offline!'
        : 'انجب وماكو نت هسه! شلون ترد رد ذكاء حي بدون إنترنت؟ الكتابة والألعاب والمحفوظات والصوت المحلي تشتغل، بس الردود الحية والمايك تحتاج نت!';
    return { reply, speakText: reply };
  }

  const reply =
    dialect === 'en-US'
      ? 'You are currently offline. Text workspace, saved chats/projects, local audio playback, and 1v1 mini-games work offline, while live AI replies and voice mic require an internet connection.'
      : 'أنت حالياً في وضع عدم الاتصال بالإنترنت. الكتابة النصية، بياناتك وإعداداتك المحفوظة، الألعاب المحلية، والتشغيل الصوتي المدعوم تعمل بدون نت؛ أما ردود الذكاء الاصطناعي الحية والمايكروفون فتحتاج إلى اتصال بالإنترنت.';
  return { reply, speakText: reply };
}
