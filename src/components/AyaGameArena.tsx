import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Download,
  ExternalLink,
  Gamepad2,
  Globe,
  Loader2,
  Maximize2,
  Minimize2,
  RefreshCw,
  Send,
  Volume2,
  X,
} from 'lucide-react';
import {
  ActiveGameSpec,
  DialectCode,
  GameEngineType,
} from '../types/aya';
import {
  GAME_SUGGESTION_SETS,
  GameReactionEvent,
  getGameReactionLine,
} from '../lib/gameCatalog';

interface AyaGameArenaProps {
  game: ActiveGameSpec;
  dialect: DialectCode;
  outOfControl: boolean;
  onChangeGame: (next: ActiveGameSpec) => void;
  onConvertNewGame: (query: string) => void;
  onReactionMessage: (text: string, speak: boolean) => void;
  onSendChatInGame: (text: string) => void;
  onClose: () => void;
}

const ALL_GAMES = [...GAME_SUGGESTION_SETS[0], ...GAME_SUGGESTION_SETS[1]];

function checkWinner3x3(b: Array<'X' | 'O' | null>): 'X' | 'O' | 'draw' | null {
  const lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];
  for (const [a, c, d] of lines) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every((v) => v !== null) ? 'draw' : null;
}

export const AyaGameArena: React.FC<AyaGameArenaProps> = ({
  game,
  dialect,
  outOfControl,
  onChangeGame,
  onConvertNewGame,
  onReactionMessage,
  onSendChatInGame,
  onClose,
}) => {
  const [userScore, setUserScore] = useState(0);
  const [ayaScore, setAyaScore] = useState(0);
  const [liveLine, setLiveLine] = useState(() =>
    getGameReactionLine('start', dialect, outOfControl)
  );
  const [speakReactions, setSpeakReactions] = useState(true);
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [roundResetNonce, setRoundResetNonce] = useState(0);
  const [quickChat, setQuickChat] = useState('');
  const [convertInput, setConvertInput] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [siteBlobUrl, setSiteBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!game.browserHtml) {
      setSiteBlobUrl(null);
      return;
    }
    const blob = new Blob([game.browserHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setSiteBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [game.browserHtml]);

  // Keep latest callbacks in refs for animation loops & iframe postMessage bridge
  const triggerReactionRef = useRef<(ev: GameReactionEvent, customDetail?: string) => void>(
    () => {}
  );
  const emitReaction = useCallback(
    (ev: GameReactionEvent, customDetail?: string) => {
      const line = customDetail?.trim() || getGameReactionLine(ev, dialect, outOfControl);
      setLiveLine(line);
      onReactionMessage(line, speakReactions);
    },
    [dialect, onReactionMessage, outOfControl, speakReactions]
  );

  useEffect(() => {
    triggerReactionRef.current = emitReaction;
  }, [emitReaction]);

  useEffect(() => {
    setUserScore(0);
    setAyaScore(0);
    setRoundResetNonce((n) => n + 1);
    const startLine = getGameReactionLine('start', dialect, outOfControl);
    setLiveLine(startLine);
  }, [game.id, dialect, outOfControl]);

  // Listen to live 1v1 events from converted browser HTML5 games
  useEffect(() => {
    if (game.engineType !== 'browser-converted') return;

    const handleMessage = (ev: MessageEvent) => {
      const payload = ev.data as
        | { type?: string; event?: GameReactionEvent; detail?: string }
        | null;
      if (!payload || payload.type !== 'AYA_GAME_EVENT') return;

      if (payload.event === 'user_score') {
        setUserScore((s) => s + 1);
        triggerReactionRef.current('user_score', payload.detail);
      } else if (payload.event === 'aya_score') {
        setAyaScore((s) => s + 1);
        triggerReactionRef.current('aya_score', payload.detail);
      } else if (payload.event === 'user_win') {
        setUserScore((s) => s + 1);
        triggerReactionRef.current('user_win', payload.detail);
      } else if (payload.event === 'aya_win') {
        setAyaScore((s) => s + 1);
        triggerReactionRef.current('aya_win', payload.detail);
      } else if (payload.event === 'taunt') {
        triggerReactionRef.current('taunt', payload.detail);
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [game.engineType]);

  const handleRestartMatch = () => {
    setRoundResetNonce((n) => n + 1);
    emitReaction('start');
  };

  const handleSwitchCatalogGame = (engineType: GameEngineType, title: string, isExt?: boolean) => {
    setShowGamePicker(false);
    onChangeGame({
      id: `game_${Date.now()}`,
      themeTitle: title,
      engineType,
      isExternalNotice: isExt,
    });
  };

  const handleDownloadConvertedHtml = () => {
    if (!game.browserHtml) return;
    const safeName =
      game.themeTitle
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'aya-browser-game';
    const blob = new Blob([game.browserHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const hasBrowserVersion = Boolean(game.browserHtml);
  const localEngine: Exclude<GameEngineType, 'browser-converted'> =
    game.engineType === 'browser-converted'
      ? game.fallbackEngine || 'battle-royale'
      : game.engineType;

  return (
    <aside
      aria-label="1v1 AYA Interactive Game Arena"
      className={
        isExpanded
          ? 'fixed inset-0 z-50 flex flex-col bg-[#0F131D]'
          : 'flex flex-col h-full bg-[#0F131D] border-l border-white/[0.08]'
      }
    >
      {/* Arena Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.08] bg-[#131722]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {game.engineType === 'browser-converted' ? (
              <Globe className="w-4 h-4 text-orange-400 shrink-0" />
            ) : (
              <Gamepad2 className="w-4 h-4 text-orange-400 shrink-0" />
            )}
            <h3 className="text-sm font-semibold text-white truncate">{game.themeTitle}</h3>
          </div>
          <p className="text-xs text-slate-400">
            أنت vs آية فقط · 1v1 Browser Arena
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {hasBrowserVersion && siteBlobUrl && (
            <a
              href={siteBlobUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="فتح كموقع مستقل في تبويب جديد"
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-orange-500 hover:bg-orange-400 text-slate-950 transition-colors flex items-center gap-1 whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">فتح كموقع</span>
            </a>
          )}

          {hasBrowserVersion && (
            <button
              type="button"
              onClick={handleDownloadConvertedHtml}
              title="تنزيل الموقع (HTML)"
              aria-label="Download browser game website"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            title={isExpanded ? 'تصغير' : 'ملء الشاشة'}
            aria-label={isExpanded ? 'Exit full screen' : 'Expand full screen'}
            className="hidden lg:flex p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSpeakReactions((v) => !v)}
            title={speakReactions ? 'Mute game voice reactions' : 'Enable game voice reactions'}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center gap-1 ${
              speakReactions
                ? 'bg-orange-500/15 border-orange-400/40 text-orange-300'
                : 'bg-[#0B0E14] border-white/10 text-slate-400'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{speakReactions ? 'صوت اللعب' : 'صامت'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowGamePicker((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            تغيير اللعبة
          </button>

          <button
            type="button"
            onClick={handleRestartMatch}
            aria-label="Restart game"
            title="إعادة الجولة"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close game arena"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Browser Edition / Local Engine Toggle when converted HTML exists */}
      {hasBrowserVersion && game.fallbackEngine && !game.isConverting && (
        <div
          dir="rtl"
          className="px-4 py-1.5 border-b border-white/[0.06] bg-[#0B0E14] flex items-center justify-between gap-2 text-xs"
        >
          <span className="text-slate-400 truncate">وضع التشغيل:</span>
          <div className="flex items-center gap-1 bg-[#131722] p-0.5 rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() =>
                onChangeGame({
                  ...game,
                  engineType: 'browser-converted',
                })
              }
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                game.engineType === 'browser-converted'
                  ? 'bg-orange-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              نسخة المتصفح المحوّلة
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeGame({
                  ...game,
                  engineType: localEngine,
                })
              }
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                game.engineType !== 'browser-converted'
                  ? 'bg-orange-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              الساحة الفورية
            </button>
          </div>
        </div>
      )}

      {/* Native Mobile / Google Play Limitation Notice */}
      {game.isExternalNotice && (
        <div
          dir="rtl"
          className="px-4 py-2 bg-amber-500/10 border-b border-amber-400/25 text-xs text-amber-200 leading-relaxed"
        >
          تنبيه: ملفات ألعاب الموبايل الأصلية (APK) لا تعمل مباشرة داخل المتصفح، لذلك تم تحويل اللعبة إلى نسخة متصفح 1 ضد 1 تفاعلية داخل آية — تلعبها أنت وآية معاً.
        </div>
      )}

      {/* Optional Quick Switcher & Converter Drawer */}
      {showGamePicker && (
        <div className="p-3 border-b border-white/[0.08] bg-[#0B0E14] space-y-2.5 max-h-64 overflow-y-auto">
          <form
            dir="rtl"
            onSubmit={(e) => {
              e.preventDefault();
              const q = convertInput.trim();
              if (!q) return;
              setConvertInput('');
              setShowGamePicker(false);
              onConvertNewGame(q);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={convertInput}
              onChange={(e) => setConvertInput(e.target.value)}
              placeholder="حوّل أي لعبة أو رابط Google Play لمتصفح (شطرنج، ببجي، لودو...)"
              className="flex-1 min-w-0 h-10 rounded-xl bg-[#131722] border border-white/10 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400/60"
            />
            <button
              type="submit"
              disabled={!convertInput.trim()}
              className="h-10 px-3 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-slate-950 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              حوّل والعب
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2">
            {ALL_GAMES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  handleSwitchCatalogGame(
                    item.engineType,
                    dialect === 'en-US' ? item.titleEn : item.titleAr,
                    item.isExternalNotice
                  )
                }
                className="text-left p-2.5 rounded-xl bg-[#131722] border border-white/10 hover:border-orange-400/50 transition-colors cursor-pointer"
              >
                <p className="text-xs font-semibold text-white truncate">
                  {dialect === 'en-US' ? item.titleEn : item.titleAr}
                </p>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {dialect === 'en-US' ? item.subtitleEn : item.subtitleAr}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Live Scoreboard (ONLY User vs AYA) */}
      <div className="grid grid-cols-3 items-center px-4 py-2.5 border-b border-white/[0.06] bg-[#0B0E14] text-center">
        <div>
          <p className="text-[11px] text-sky-400 font-medium">أنت · You</p>
          <p className="text-xl font-bold font-mono tabular-nums text-white">{userScore}</p>
        </div>
        <div className="text-xs font-semibold text-slate-500">1 vs 1</div>
        <div>
          <p className="text-[11px] text-orange-400 font-medium">آية · AYA</p>
          <p className="text-xl font-bold font-mono tabular-nums text-white">{ayaScore}</p>
        </div>
      </div>

      {/* Main Playable Viewport */}
      {game.isConverting ? (
        <div
          dir="rtl"
          className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center bg-[#0B0E14] space-y-4"
        >
          <Loader2 className="w-8 h-8 animate-spin text-orange-400" />
          <div className="space-y-1.5 max-w-xs">
            <p className="text-sm font-semibold text-white">
              جاري تحويل اللعبة إلى متصفح 1 ضد 1...
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              آية تبني نسخة المتصفح الخاصة باللعبة المطلوبة حتى تفتح وتلعب بها أنت وآية مباشرة.
            </p>
          </div>
          {game.fallbackEngine && (
            <button
              type="button"
              onClick={() =>
                onChangeGame({
                  ...game,
                  isConverting: false,
                  engineType: game.fallbackEngine!,
                })
              }
              className="px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-slate-200 border border-white/10 transition-colors cursor-pointer"
            >
              تشغيل الساحة الفورية الآن بدون انتظار
            </button>
          )}
        </div>
      ) : game.engineType === 'browser-converted' && game.browserHtml ? (
        <div className="flex-1 min-h-0 relative bg-[#0B0E14]">
          <iframe
            key={`${game.id}_${roundResetNonce}`}
            title={game.themeTitle}
            srcDoc={game.browserHtml}
            sandbox="allow-scripts allow-modals"
            className="w-full h-full border-0 bg-[#0B111C]"
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex flex-col items-center justify-center bg-[#0B0E14]">
          {(localEngine === 'battle-royale' ||
            localEngine === 'tank-duel' ||
            localEngine === 'space-duel' ||
            localEngine === 'air-hockey') && (
            <Canvas1v1Arena
              key={`${localEngine}_${roundResetNonce}`}
              engineType={localEngine}
              outOfControl={outOfControl}
              onUserScore={() => {
                setUserScore((s) => s + 1);
                triggerReactionRef.current('user_score');
              }}
              onAyaScore={() => {
                setAyaScore((s) => s + 1);
                triggerReactionRef.current('aya_score');
              }}
              onMatchEnd={(winner) => {
                triggerReactionRef.current(winner === 'user' ? 'user_win' : 'aya_win');
              }}
            />
          )}

          {localEngine === 'tictactoe' && (
            <TicTacToe1v1
              key={`ttt_${roundResetNonce}`}
              onUserWin={() => {
                setUserScore((s) => s + 1);
                emitReaction('user_win');
              }}
              onAyaWin={() => {
                setAyaScore((s) => s + 1);
                emitReaction('aya_win');
              }}
              onDraw={() => emitReaction('taunt')}
            />
          )}

          {localEngine === 'penalty-duel' && (
            <Penalty1v1
              key={`pen_${roundResetNonce}`}
              onUserGoal={() => {
                setUserScore((s) => s + 1);
                emitReaction('user_score');
              }}
              onAyaGoal={() => {
                setAyaScore((s) => s + 1);
                emitReaction('aya_score');
              }}
              onSave={() => emitReaction('taunt')}
            />
          )}

          {localEngine === 'reflex-duel' && (
            <Reflex1v1
              key={`ref_${roundResetNonce}`}
              outOfControl={outOfControl}
              onUserRound={() => {
                setUserScore((s) => s + 1);
                emitReaction('user_score');
              }}
              onAyaRound={() => {
                setAyaScore((s) => s + 1);
                emitReaction('aya_score');
              }}
            />
          )}

          {localEngine === 'rps-blitz' && (
            <Rps1v1
              key={`rps_${roundResetNonce}`}
              onUserPoint={() => {
                setUserScore((s) => s + 1);
                emitReaction('user_score');
              }}
              onAyaPoint={() => {
                setAyaScore((s) => s + 1);
                emitReaction('aya_score');
              }}
              onTie={() => emitReaction('taunt')}
            />
          )}
        </div>
      )}

      {/* Live AYA Reaction + In-Game Chat Bar */}
      <div className="shrink-0 border-t border-white/[0.08] bg-[#131722] p-3 space-y-2.5">
        <div
          dir={dialect === 'en-US' || dialect === 'es-ES' ? 'ltr' : 'rtl'}
          className={`px-3 py-2 rounded-xl border text-xs leading-relaxed flex items-center justify-between gap-2 ${
            outOfControl
              ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
              : 'bg-orange-500/10 border-orange-400/30 text-orange-100'
          }`}
        >
          <span className="font-medium">{liveLine}</span>
          <button
            type="button"
            onClick={() => emitReaction('taunt')}
            className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/15 text-[11px] text-white shrink-0 cursor-pointer"
          >
            استفزاز
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const msg = quickChat.trim();
            if (!msg) return;
            setQuickChat('');
            onSendChatInGame(msg);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            dir={dialect === 'en-US' || dialect === 'es-ES' ? 'ltr' : 'rtl'}
            value={quickChat}
            onChange={(e) => setQuickChat(e.target.value)}
            placeholder="كلم آية أو اتحدّاها أثناء اللعب..."
            className="flex-1 min-w-0 h-11 rounded-xl bg-[#0B0E14] border border-white/10 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-orange-400/60"
          />
          <button
            type="submit"
            disabled={!quickChat.trim()}
            aria-label="Send in-game message"
            className="h-11 px-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 disabled:opacity-40 text-slate-950 flex items-center justify-center transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </aside>
  );
};

/* ---------- 1. Real-time Canvas 1v1 Arena (Battle-Royale / Tank / Space / Air-Hockey) ---------- */

const Canvas1v1Arena: React.FC<{
  engineType: 'battle-royale' | 'tank-duel' | 'space-duel' | 'air-hockey';
  outOfControl: boolean;
  onUserScore: () => void;
  onAyaScore: () => void;
  onMatchEnd: (winner: 'user' | 'aya') => void;
}> = ({ engineType, outOfControl, onUserScore, onAyaScore, onMatchEnd }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef({ up: false, down: false, left: false, right: false, fire: false });
  const pointerTargetRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 220,
    y: 300,
    active: false,
  });
  const [roundMessage, setRoundMessage] = useState<string | null>(null);

  const cbRef = useRef({ onUserScore, onAyaScore, onMatchEnd });
  useEffect(() => {
    cbRef.current = { onUserScore, onAyaScore, onMatchEnd };
  }, [onUserScore, onAyaScore, onMatchEnd]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') inputRef.current.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') inputRef.current.down = true;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') inputRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') inputRef.current.right = true;
      if (e.key === ' ') inputRef.current.fire = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') inputRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') inputRef.current.down = false;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') inputRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') inputRef.current.right = false;
      if (e.key === ' ') inputRef.current.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 440;
    const H = 380;
    let rafId = 0;
    let running = true;

    const crates =
      engineType === 'battle-royale' || engineType === 'tank-duel'
        ? [
            { x: 110, y: 120, w: 46, h: 46 },
            { x: 284, y: 120, w: 46, h: 46 },
            { x: 197, y: 170, w: 46, h: 40 },
            { x: 110, y: 245, w: 46, h: 42 },
            { x: 284, y: 245, w: 46, h: 42 },
          ]
        : [];

    const state = {
      user: { x: 220, y: 330, hp: 100, vx: 0, vy: 0, cooldown: 0 },
      aya: { x: 220, y: 55, hp: 100, vx: 2.1, vy: 1.1, cooldown: 30 },
      puck: { x: 220, y: 190, vx: 3.1, vy: 3.4 },
      bullets: [] as Array<{ x: number; y: number; vx: number; vy: number; owner: 'user' | 'aya'; bounces: number }>,
      stormRadius: 270,
      tick: 0,
      pauseUntil: 0,
    };

    const resetRound = () => {
      state.user.x = 220;
      state.user.y = 330;
      state.user.hp = 100;
      state.aya.x = 220;
      state.aya.y = 55;
      state.aya.hp = 100;
      state.bullets = [];
      state.stormRadius = 270;
      state.puck = {
        x: 220,
        y: 190,
        vx: (Math.random() > 0.5 ? 1 : -1) * 3.2,
        vy: (Math.random() > 0.5 ? 1 : -1) * 3.5,
      };
      state.pauseUntil = Date.now() + 900;
    };

    const loop = () => {
      if (!running) return;
      state.tick += 1;
      const now = Date.now();

      // Background
      ctx.fillStyle = engineType === 'space-duel' ? '#070A13' : '#0B111C';
      ctx.fillRect(0, 0, W, H);

      // Subtle grid
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < W; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy < H; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      if (engineType === 'air-hockey') {
        // Center line & goals
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath();
        ctx.moveTo(0, H / 2);
        ctx.lineTo(W, H / 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(249,115,22,0.22)';
        ctx.fillRect(W / 2 - 60, 0, 120, 8);
        ctx.fillStyle = 'rgba(56,189,248,0.22)';
        ctx.fillRect(W / 2 - 60, H - 8, 120, 8);

        if (now > state.pauseUntil) {
          setRoundMessage(null);
          // Move User paddle
          const spd = 4.5;
          if (inputRef.current.left) state.user.x -= spd;
          if (inputRef.current.right) state.user.x += spd;
          if (inputRef.current.up) state.user.y -= spd;
          if (inputRef.current.down) state.user.y += spd;
          if (pointerTargetRef.current.active) {
            state.user.x += (pointerTargetRef.current.x - state.user.x) * 0.25;
            state.user.y += (Math.max(H / 2 + 22, pointerTargetRef.current.y) - state.user.y) * 0.25;
          }
          state.user.x = Math.max(24, Math.min(W - 24, state.user.x));
          state.user.y = Math.max(H / 2 + 22, Math.min(H - 24, state.user.y));

          // Move AYA AI paddle
          const aiSpeed = outOfControl ? 4.3 : 3.2;
          const targetX = state.puck.y < H / 2 ? state.puck.x : W / 2;
          state.aya.x += Math.sign(targetX - state.aya.x) * Math.min(aiSpeed, Math.abs(targetX - state.aya.x));
          state.aya.x = Math.max(24, Math.min(W - 24, state.aya.x));

          // Move Puck
          state.puck.x += state.puck.vx;
          state.puck.y += state.puck.vy;
          if (state.puck.x < 12 || state.puck.x > W - 12) {
            state.puck.vx *= -1;
            state.puck.x = Math.max(12, Math.min(W - 12, state.puck.x));
          }

          // Goals
          if (state.puck.y < 10) {
            if (Math.abs(state.puck.x - W / 2) < 60) {
              cbRef.current.onUserScore();
              setRoundMessage('هدف لك!');
              resetRound();
            } else {
              state.puck.vy *= -1;
              state.puck.y = 12;
            }
          } else if (state.puck.y > H - 10) {
            if (Math.abs(state.puck.x - W / 2) < 60) {
              cbRef.current.onAyaScore();
              setRoundMessage('نقطة لآية!');
              resetRound();
            } else {
              state.puck.vy *= -1;
              state.puck.y = H - 12;
            }
          }

          // Paddle collisions
          [
            { p: state.user, isUser: true },
            { p: state.aya, isUser: false },
          ].forEach(({ p }) => {
            const dx = state.puck.x - p.x;
            const dy = state.puck.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 32 && dist > 0.1) {
              const nx = dx / dist;
              const ny = dy / dist;
              const speed = Math.min(7.4, Math.hypot(state.puck.vx, state.puck.vy) + 0.35);
              state.puck.vx = nx * speed;
              state.puck.vy = ny * speed;
              state.puck.x = p.x + nx * 33;
              state.puck.y = p.y + ny * 33;
            }
          });
        }

        // Draw paddles + puck
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(state.user.x, state.user.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = outOfControl ? '#FB7185' : '#FB923C';
        ctx.beginPath();
        ctx.arc(state.aya.x, state.aya.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.arc(state.puck.x, state.puck.y, 11, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Battle-Royale / Tank / Space 1v1 Duel
        if (engineType === 'battle-royale') {
          state.stormRadius = Math.max(95, state.stormRadius - 0.08);
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, state.stormRadius, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Crates / Cover
        crates.forEach((c) => {
          ctx.fillStyle = engineType === 'tank-duel' ? '#334155' : '#78350F';
          ctx.strokeStyle = 'rgba(255,255,255,0.16)';
          ctx.lineWidth = 1.5;
          ctx.fillRect(c.x, c.y, c.w, c.h);
          ctx.strokeRect(c.x, c.y, c.w, c.h);
        });

        if (now > state.pauseUntil) {
          setRoundMessage(null);
          // User movement
          const spd = 3.2;
          let ux = state.user.x;
          let uy = state.user.y;
          if (inputRef.current.left) ux -= spd;
          if (inputRef.current.right) ux += spd;
          if (inputRef.current.up) uy -= spd;
          if (inputRef.current.down) uy += spd;
          if (pointerTargetRef.current.active) {
            ux += (pointerTargetRef.current.x - ux) * 0.14;
            uy += (pointerTargetRef.current.y - uy) * 0.14;
          }
          ux = Math.max(20, Math.min(W - 20, ux));
          uy = Math.max(20, Math.min(H - 20, uy));
          const hitsCrate = (x: number, y: number) =>
            crates.some((c) => x > c.x - 14 && x < c.x + c.w + 14 && y > c.y - 14 && y < c.y + c.h + 14);
          if (!hitsCrate(ux, state.user.y)) state.user.x = ux;
          if (!hitsCrate(state.user.x, uy)) state.user.y = uy;

          // User firing (auto-aims toward AYA)
          if (state.user.cooldown > 0) state.user.cooldown -= 1;
          if (inputRef.current.fire && state.user.cooldown <= 0) {
            const dx = state.aya.x - state.user.x;
            const dy = state.aya.y - state.user.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            state.bullets.push({
              x: state.user.x,
              y: state.user.y,
              vx: (dx / d) * 6.5,
              vy: (dy / d) * 6.5,
              owner: 'user',
              bounces: engineType === 'tank-duel' ? 1 : 0,
            });
            state.user.cooldown = 16;
          }

          // AYA AI movement & firing
          const aiMult = outOfControl ? 1.25 : 0.95;
          let ax = state.aya.x + Math.sin(state.tick * 0.04) * 2.4 * aiMult;
          let ay = state.aya.y + Math.cos(state.tick * 0.03) * 1.4 * aiMult;
          ax = Math.max(22, Math.min(W - 22, ax));
          ay = Math.max(22, Math.min(H / 2 + 40, ay));
          if (!hitsCrate(ax, state.aya.y)) state.aya.x = ax;
          if (!hitsCrate(state.aya.x, ay)) state.aya.y = ay;

          if (state.aya.cooldown > 0) state.aya.cooldown -= 1;
          if (state.aya.cooldown <= 0) {
            const dx = state.user.x - state.aya.x;
            const dy = state.user.y - state.aya.y;
            const d = Math.max(1, Math.hypot(dx, dy));
            const spread = (Math.random() - 0.5) * (outOfControl ? 0.14 : 0.28);
            const ang = Math.atan2(dy, dx) + spread;
            state.bullets.push({
              x: state.aya.x,
              y: state.aya.y,
              vx: Math.cos(ang) * 5.2,
              vy: Math.sin(ang) * 5.2,
              owner: 'aya',
              bounces: engineType === 'tank-duel' ? 1 : 0,
            });
            state.aya.cooldown = outOfControl ? 28 : 40;
          }

          // Storm damage
          if (engineType === 'battle-royale') {
            if (Math.hypot(state.user.x - W / 2, state.user.y - H / 2) > state.stormRadius) {
              state.user.hp -= 0.22;
            }
            if (Math.hypot(state.aya.x - W / 2, state.aya.y - H / 2) > state.stormRadius) {
              state.aya.hp -= 0.22;
            }
          }

          // Update bullets
          state.bullets = state.bullets.filter((b) => {
            b.x += b.vx;
            b.y += b.vy;
            if (b.x < 4 || b.x > W - 4) {
              if (b.bounces > 0) {
                b.vx *= -1;
                b.bounces -= 1;
              } else return false;
            }
            if (b.y < 4 || b.y > H - 4) {
              if (b.bounces > 0) {
                b.vy *= -1;
                b.bounces -= 1;
              } else return false;
            }
            if (crates.some((c) => b.x > c.x && b.x < c.x + c.w && b.y > c.y && b.y < c.y + c.h)) {
              return false;
            }
            if (b.owner === 'user' && Math.hypot(b.x - state.aya.x, b.y - state.aya.y) < 18) {
              state.aya.hp -= 20;
              return false;
            }
            if (b.owner === 'aya' && Math.hypot(b.x - state.user.x, b.y - state.user.y) < 18) {
              state.user.hp -= 16;
              return false;
            }
            return true;
          });

          if (state.aya.hp <= 0) {
            cbRef.current.onUserScore();
            cbRef.current.onMatchEnd('user');
            setRoundMessage('فزت بالجولة على آية!');
            resetRound();
          } else if (state.user.hp <= 0) {
            cbRef.current.onAyaScore();
            cbRef.current.onMatchEnd('aya');
            setRoundMessage('آية فازت بهذي الجولة!');
            resetRound();
          }
        }

        // Bullets
        state.bullets.forEach((b) => {
          ctx.fillStyle = b.owner === 'user' ? '#38BDF8' : '#FB923C';
          ctx.beginPath();
          ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });

        // Draw Fighters (ONLY User & AYA)
        // User
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(state.user.x, state.user.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0B0E14';
        ctx.fillRect(state.user.x - 18, state.user.y + 20, 36, 5);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(state.user.x - 18, state.user.y + 20, (36 * Math.max(0, state.user.hp)) / 100, 5);

        // AYA
        ctx.fillStyle = outOfControl ? '#FB7185' : '#F97316';
        ctx.beginPath();
        ctx.arc(state.aya.x, state.aya.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0B0E14';
        ctx.fillRect(state.aya.x - 18, state.aya.y - 26, 36, 5);
        ctx.fillStyle = outOfControl ? '#FB7185' : '#FB923C';
        ctx.fillRect(state.aya.x - 18, state.aya.y - 26, (36 * Math.max(0, state.aya.hp)) / 100, 5);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      running = false;
      cancelAnimationFrame(rafId);
    };
  }, [engineType, outOfControl]);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>, isDown: boolean) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 440;
    const y = ((e.clientY - rect.top) / rect.height) * 380;
    pointerTargetRef.current = { x, y, active: isDown };
  };

  return (
    <div className="w-full max-w-[440px] space-y-2.5">
      <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0B111C]">
        <canvas
          ref={canvasRef}
          width={440}
          height={380}
          onPointerDown={(e) => handleCanvasPointer(e, true)}
          onPointerMove={(e) => {
            if (e.buttons > 0 || pointerTargetRef.current.active) {
              handleCanvasPointer(e, true);
            }
          }}
          onPointerUp={() => {
            pointerTargetRef.current.active = false;
          }}
          onPointerCancel={() => {
            pointerTargetRef.current.active = false;
          }}
          style={{ touchAction: 'none' }}
          className="w-full h-auto block cursor-crosshair"
        />
        {roundMessage && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 pointer-events-none">
            <span className="px-4 py-2 rounded-xl bg-[#131722] border border-orange-400/50 text-sm font-bold text-white">
              {roundMessage}
            </span>
          </div>
        )}
      </div>

      {/* Touch & Desktop Controls */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
        <span>حرّك بالسحب أو WASD / الأسهم</span>
        {engineType !== 'air-hockey' && (
          <button
            type="button"
            onPointerDown={() => {
              inputRef.current.fire = true;
            }}
            onPointerUp={() => {
              inputRef.current.fire = false;
            }}
            onPointerLeave={() => {
              inputRef.current.fire = false;
            }}
            onPointerCancel={() => {
              inputRef.current.fire = false;
            }}
            style={{ touchAction: 'none' }}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 active:scale-95 text-slate-950 font-semibold transition-transform select-none cursor-pointer"
          >
            <Crosshair className="w-4 h-4" />
            <span>إطلاق نار (Space)</span>
          </button>
        )}
      </div>
    </div>
  );
};

/* ---------- 2. 1v1 Tic-Tac-Toe ---------- */

const TicTacToe1v1: React.FC<{
  onUserWin: () => void;
  onAyaWin: () => void;
  onDraw: () => void;
}> = ({ onUserWin, onAyaWin, onDraw }) => {
  const [board, setBoard] = useState<Array<'X' | 'O' | null>>(Array(9).fill(null));
  const [status, setStatus] = useState<string>('دورك (X)');
  const [locked, setLocked] = useState(false);

  const handleCellClick = (idx: number) => {
    if (board[idx] || locked) return;
    const next = [...board];
    next[idx] = 'X';
    const w1 = checkWinner3x3(next);
    if (w1 === 'X') {
      setBoard(next);
      setStatus('فزت!');
      setLocked(true);
      onUserWin();
      return;
    }
    if (w1 === 'draw') {
      setBoard(next);
      setStatus('تعادل!');
      setLocked(true);
      onDraw();
      return;
    }

    setBoard(next);
    setLocked(true);
    setStatus('دور آية...');
    setTimeout(() => {
      const empty = next.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empty.length === 0) return;
      // Pick winning/blocking or random cell
      let pick = empty[Math.floor(Math.random() * empty.length)];
      for (const candidate of empty) {
        const testWin = [...next];
        testWin[candidate] = 'O';
        if (checkWinner3x3(testWin) === 'O') {
          pick = candidate;
          break;
        }
        const testBlock = [...next];
        testBlock[candidate] = 'X';
        if (checkWinner3x3(testBlock) === 'X') {
          pick = candidate;
        }
      }
      next[pick] = 'O';
      setBoard([...next]);
      const w2 = checkWinner3x3(next);
      if (w2 === 'O') {
        setStatus('آية فازت!');
        onAyaWin();
      } else if (w2 === 'draw') {
        setStatus('تعادل!');
        onDraw();
      } else {
        setStatus('دورك (X)');
        setLocked(false);
      }
    }, 360);
  };

  return (
    <div className="w-full max-w-xs space-y-4 text-center">
      <p className="text-sm font-medium text-slate-200">{status}</p>
      <div className="grid grid-cols-3 gap-2.5">
        {board.map((cell, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => handleCellClick(idx)}
            className={`aspect-square rounded-2xl border text-3xl font-bold flex items-center justify-center transition-colors cursor-pointer ${
              cell === 'X'
                ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                : cell === 'O'
                ? 'bg-orange-500/15 border-orange-400/50 text-orange-300'
                : 'bg-[#131722] border-white/10 hover:border-white/25 text-white'
            }`}
          >
            {cell}
          </button>
        ))}
      </div>
      {locked && (
        <button
          type="button"
          onClick={() => {
            setBoard(Array(9).fill(null));
            setStatus('دورك (X)');
            setLocked(false);
          }}
          className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-semibold cursor-pointer"
        >
          جولة جديدة
        </button>
      )}
    </div>
  );
};

/* ---------- 3. 1v1 Penalty Shootout ---------- */

const Penalty1v1: React.FC<{
  onUserGoal: () => void;
  onAyaGoal: () => void;
  onSave: () => void;
}> = ({ onUserGoal, onAyaGoal, onSave }) => {
  const [phase, setPhase] = useState<'shoot' | 'defend'>('shoot');
  const [feedback, setFeedback] = useState('دورك بالتسديد! اختر زاوية المرمى');

  const zones = ['أعلى يسار', 'الوسط', 'أعلى يمين', 'أسفل يسار', 'أسفل يمين'];

  const handlePick = (idx: number) => {
    const ayaPick = Math.floor(Math.random() * zones.length);
    if (phase === 'shoot') {
      if (idx === ayaPick) {
        setFeedback(`آية صدّت الكرة من ${zones[idx]}! الآن دورك بالحراسة`);
        onSave();
      } else {
        setFeedback(`قووول! سجلت في ${zones[idx]}! الآن دورك بالحراسة`);
        onUserGoal();
      }
      setPhase('defend');
    } else {
      if (idx === ayaPick) {
        setFeedback(`صدّة بطولية! منعت آية من التسجيل في ${zones[idx]}`);
        onSave();
      } else {
        setFeedback(`هدف لآية في ${zones[ayaPick]}! الآن دورك بالتسديد`);
        onAyaGoal();
      }
      setPhase('shoot');
    }
  };

  return (
    <div className="w-full max-w-sm space-y-4 text-center">
      <p className="text-sm font-semibold text-white">
        {phase === 'shoot' ? 'أنت المهاجم · آية الحارسة' : 'أنت الحارس · آية المهاجمة'}
      </p>
      <p className="text-xs text-slate-300">{feedback}</p>
      <div className="grid grid-cols-3 gap-2 p-4 rounded-2xl bg-[#131722] border-2 border-emerald-500/40">
        {zones.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => handlePick(idx)}
            className="py-4 px-2 rounded-xl bg-[#0B0E14] border border-white/10 hover:border-orange-400/60 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

/* ---------- 4. 1v1 Quick-Draw Reflex Duel ---------- */

const Reflex1v1: React.FC<{
  outOfControl: boolean;
  onUserRound: () => void;
  onAyaRound: () => void;
}> = ({ outOfControl, onUserRound, onAyaRound }) => {
  const [state, setState] = useState<'idle' | 'waiting' | 'go' | 'result'>('idle');
  const [msg, setMsg] = useState('اضغط ابدأ وانتظر الإشارة الخضراء!');
  const goTimeRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const startRound = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setState('waiting');
    setMsg('استعد... لا تضغط قبل الإشارة!');
    const delay = 1100 + Math.random() * 2000;
    timerRef.current = setTimeout(() => {
      goTimeRef.current = performance.now();
      setState('go');
      setMsg('اضغط الآن!!');
      const ayaReactionMs = outOfControl ? 280 : 380;
      timerRef.current = setTimeout(() => {
        setState((curr) => {
          if (curr === 'go') {
            setMsg(`آية سبقتك بـ ${ayaReactionMs}ms!`);
            onAyaRound();
            return 'result';
          }
          return curr;
        });
      }, ayaReactionMs);
    }, delay);
  };

  const handleTap = () => {
    if (state === 'idle' || state === 'result') {
      startRound();
      return;
    }
    if (state === 'waiting') {
      if (timerRef.current) clearTimeout(timerRef.current);
      setState('result');
      setMsg('استعجلت قبل الإشارة! النقطة لآية');
      onAyaRound();
      return;
    }
    if (state === 'go') {
      if (timerRef.current) clearTimeout(timerRef.current);
      const ms = Math.round(performance.now() - goTimeRef.current);
      setState('result');
      setMsg(`أسرع من آية! (${ms}ms)`);
      onUserRound();
    }
  };

  return (
    <div className="w-full max-w-xs space-y-4 text-center">
      <p className="text-sm text-slate-200 font-medium">{msg}</p>
      <button
        type="button"
        onClick={handleTap}
        className={`w-full h-44 rounded-2xl border-2 text-lg font-bold transition-colors cursor-pointer ${
          state === 'go'
            ? 'bg-emerald-500 border-emerald-300 text-slate-950'
            : state === 'waiting'
            ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
            : 'bg-[#131722] border-orange-400/40 text-white hover:bg-[#1a2030]'
        }`}
      >
        {state === 'idle'
          ? 'ابدأ الجولة'
          : state === 'waiting'
          ? 'انتظر...'
          : state === 'go'
          ? 'اضغط الآن!'
          : 'جولة جديدة'}
      </button>
    </div>
  );
};

/* ---------- 5. 1v1 Rock Paper Scissors Blitz ---------- */

const Rps1v1: React.FC<{
  onUserPoint: () => void;
  onAyaPoint: () => void;
  onTie: () => void;
}> = ({ onUserPoint, onAyaPoint, onTie }) => {
  const [lastResult, setLastResult] = useState('اختر حركتك لمواجهة آية!');
  const choices = [
    { id: 'rock', label: 'حجرة' },
    { id: 'paper', label: 'ورقة' },
    { id: 'scissors', label: 'مقص' },
  ] as const;

  const play = (userChoice: 'rock' | 'paper' | 'scissors') => {
    const ayaChoice = choices[Math.floor(Math.random() * 3)].id;
    const ayaLabel = choices.find((c) => c.id === ayaChoice)!.label;
    if (userChoice === ayaChoice) {
      setLastResult(`تعادل! آية اختارت ${ayaLabel}`);
      onTie();
      return;
    }
    const win =
      (userChoice === 'rock' && ayaChoice === 'scissors') ||
      (userChoice === 'paper' && ayaChoice === 'rock') ||
      (userChoice === 'scissors' && ayaChoice === 'paper');
    if (win) {
      setLastResult(`فزت! آية اختارت ${ayaLabel}`);
      onUserPoint();
    } else {
      setLastResult(`آية فازت عليك باختيار ${ayaLabel}!`);
      onAyaPoint();
    }
  };

  return (
    <div className="w-full max-w-sm space-y-5 text-center">
      <p className="text-sm font-medium text-slate-200">{lastResult}</p>
      <div className="grid grid-cols-3 gap-3">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => play(c.id)}
            className="py-5 px-3 rounded-2xl bg-[#131722] border border-white/10 hover:border-orange-400/60 text-sm font-bold text-white transition-colors cursor-pointer"
          >
            {c.label}
          </button>
        ))}
      </div>
    </div>
  );
};
