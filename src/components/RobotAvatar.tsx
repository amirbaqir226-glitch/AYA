import React, { useEffect, useState } from 'react';
import {
  RobotAccessory,
  RobotColorId,
  RobotConfig,
  RobotEyeStyle,
  RobotMood,
} from '../types/aya';

const COLOR_THEMES: Record<
  RobotColorId,
  { label: string; primary: string; glow: string; dark: string; cheek: string }
> = {
  orange: {
    label: 'AYA Orange',
    primary: '#FB923C',
    glow: 'rgba(249, 115, 22, 0.28)',
    dark: '#7C2D12',
    cheek: '#F43F5E',
  },
  cyan: {
    label: 'Sky Pulse',
    primary: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.22)',
    dark: '#0C4A6E',
    cheek: '#F472B6',
  },
  violet: {
    label: 'Violet Star',
    primary: '#A78BFA',
    glow: 'rgba(167, 139, 250, 0.22)',
    dark: '#4C1D95',
    cheek: '#FB7185',
  },
  emerald: {
    label: 'Mint Spark',
    primary: '#34D399',
    glow: 'rgba(52, 211, 153, 0.22)',
    dark: '#064E3B',
    cheek: '#FDA4AF',
  },
  amber: {
    label: 'Solar Gold',
    primary: '#FBBF24',
    glow: 'rgba(251, 191, 36, 0.22)',
    dark: '#78350F',
    cheek: '#FB7185',
  },
  rose: {
    label: 'Coral Rose',
    primary: '#FB7185',
    glow: 'rgba(251, 113, 133, 0.22)',
    dark: '#881337',
    cheek: '#FDE047',
  },
  slate: {
    label: 'Mono Pearl',
    primary: '#E2E8F0',
    glow: 'rgba(226, 232, 240, 0.16)',
    dark: '#334155',
    cheek: '#F472B6',
  },
};

const EYE_OPTIONS: { id: RobotEyeStyle; label: string }[] = [
  { id: 'kawaii', label: 'Kawaii' },
  { id: 'round', label: 'Friendly' },
  { id: 'visor', label: 'Visor' },
  { id: 'starry', label: 'Starry' },
  { id: 'chill', label: 'Chill' },
];

const ACCESSORY_OPTIONS: { id: RobotAccessory; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'headphones', label: 'Headphones' },
  { id: 'cat-ears', label: 'Cat Ears' },
  { id: 'crown', label: 'Crown' },
  { id: 'halo', label: 'Halo' },
  { id: 'glasses', label: 'Glasses' },
];

interface RobotAvatarProps {
  config: RobotConfig;
  mood: RobotMood;
  outOfControl?: boolean;
  compact?: boolean;
  showCustomizer?: boolean;
  onChangeConfig?: (next: RobotConfig) => void;
  onToggleCustomizer?: () => void;
}

export const RobotAvatar: React.FC<RobotAvatarProps> = ({
  config,
  mood,
  outOfControl = false,
  compact = false,
  showCustomizer = false,
  onChangeConfig,
  onToggleCustomizer,
}) => {
  const [isBlinking, setIsBlinking] = useState(false);
  const [happyBoop, setHappyBoop] = useState(false);

  const theme = COLOR_THEMES[config.color] || COLOR_THEMES.orange;

  useEffect(() => {
    const interval = setInterval(() => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 160);
    }, 3800);
    return () => clearInterval(interval);
  }, []);

  const handleTapRobot = () => {
    setHappyBoop(true);
    setTimeout(() => setHappyBoop(false), 900);
  };

  const renderEyes = () => {
    if (isBlinking && mood !== 'thinking') {
      return (
        <g stroke={theme.primary} strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M 68 104 Q 82 110 96 104" />
          <path d="M 144 104 Q 158 110 172 104" />
        </g>
      );
    }

    if (happyBoop || mood === 'listening') {
      return (
        <g>
          <path
            d="M 66 106 Q 82 88 98 106"
            stroke={theme.primary}
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M 142 106 Q 158 88 174 106"
            stroke={theme.primary}
            strokeWidth="6"
            strokeLinecap="round"
            fill="none"
          />
        </g>
      );
    }

    if (mood === 'thinking') {
      return (
        <g>
          <circle cx="82" cy="102" r="14" fill={theme.primary} opacity="0.25" />
          <circle cx="86" cy="98" r="7" fill={theme.primary} />
          <circle cx="158" cy="102" r="14" fill={theme.primary} opacity="0.25" />
          <circle cx="162" cy="98" r="7" fill={theme.primary} />
        </g>
      );
    }

    switch (config.eyeStyle) {
      case 'visor':
        return (
          <g>
            <rect
              x="56"
              y="88"
              width="128"
              height="28"
              rx="14"
              fill={theme.dark}
              stroke={theme.primary}
              strokeWidth="2.5"
            />
            <rect x="68" y="96" width="38" height="12" rx="6" fill={theme.primary} />
            <rect x="134" y="96" width="38" height="12" rx="6" fill={theme.primary} />
          </g>
        );
      case 'starry':
        return (
          <g fill={theme.primary}>
            <path d="M82 84 L87 96 L100 98 L90 107 L93 120 L82 113 L71 120 L74 107 L64 98 L77 96 Z" />
            <path d="M158 84 L163 96 L176 98 L166 107 L169 120 L158 113 L147 120 L150 107 L140 98 L153 96 Z" />
          </g>
        );
      case 'chill':
        return (
          <g>
            <rect x="64" y="96" width="36" height="12" rx="6" fill={theme.primary} />
            <rect x="140" y="96" width="36" height="12" rx="6" fill={theme.primary} />
          </g>
        );
      case 'round':
        return (
          <g>
            <circle cx="82" cy="102" r="15" fill={theme.primary} />
            <circle cx="87" cy="97" r="4.5" fill="#FFFFFF" />
            <circle cx="158" cy="102" r="15" fill={theme.primary} />
            <circle cx="163" cy="97" r="4.5" fill="#FFFFFF" />
          </g>
        );
      case 'kawaii':
      default:
        return (
          <g>
            <ellipse cx="82" cy="102" rx="15" ry="18" fill={theme.primary} />
            <circle cx="88" cy="95" r="5.5" fill="#FFFFFF" />
            <circle cx="76" cy="109" r="2.5" fill="#FFFFFF" opacity="0.8" />
            <ellipse cx="158" cy="102" rx="15" ry="18" fill={theme.primary} />
            <circle cx="164" cy="95" r="5.5" fill="#FFFFFF" />
            <circle cx="152" cy="109" r="2.5" fill="#FFFFFF" opacity="0.8" />
          </g>
        );
    }
  };

  const renderMouth = () => {
    if (mood === 'speaking' || mood === 'listening') {
      const barHeights = mood === 'speaking' ? [14, 24, 18, 26, 14] : [10, 18, 14, 18, 10];
      return (
        <g transform="translate(94, 134)">
          {barHeights.map((h, i) => (
            <rect
              key={i}
              x={i * 11}
              y={14 - h / 2}
              width="6"
              height={h}
              rx="3"
              fill={theme.primary}
              className="animate-aya-wave"
              style={{ animationDelay: `${i * 0.09}s` }}
            />
          ))}
        </g>
      );
    }

    if (mood === 'thinking') {
      return (
        <g fill={theme.primary}>
          <circle cx="106" cy="144" r="3.5" opacity="0.6" />
          <circle cx="120" cy="144" r="3.5" opacity="0.9" />
          <circle cx="134" cy="144" r="3.5" opacity="0.6" />
        </g>
      );
    }

    if (outOfControl) {
      return (
        <path
          d="M 102 146 L 122 138 L 138 144"
          stroke="#FB7185"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      );
    }

    return (
      <path
        d={happyBoop ? 'M 102 138 Q 120 158 138 138' : 'M 106 140 Q 120 152 134 140'}
        stroke={theme.primary}
        strokeWidth="4.5"
        strokeLinecap="round"
        fill="none"
      />
    );
  };

  const renderAccessory = () => {
    switch (config.accessory) {
      case 'cat-ears':
        return (
          <g>
            <path d="M 48 64 L 62 24 L 88 52 Z" fill="#1E293B" stroke={theme.primary} strokeWidth="3" />
            <path d="M 56 56 L 64 34 L 78 50 Z" fill={theme.primary} opacity="0.35" />
            <path d="M 192 64 L 178 24 L 152 52 Z" fill="#1E293B" stroke={theme.primary} strokeWidth="3" />
            <path d="M 184 56 L 176 34 L 162 50 Z" fill={theme.primary} opacity="0.35" />
          </g>
        );
      case 'crown':
        return (
          <path
            d="M 84 48 L 92 22 L 108 38 L 120 16 L 132 38 L 148 22 L 156 48 Z"
            fill="#FBBF24"
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
        );
      case 'halo':
        return (
          <ellipse
            cx="120"
            cy="24"
            rx="42"
            ry="9"
            fill="none"
            stroke={theme.primary}
            strokeWidth="4.5"
            opacity="0.9"
          />
        );
      case 'headphones':
        return (
          <g>
            <path
              d="M 34 114 C 34 38, 206 38, 206 114"
              fill="none"
              stroke={theme.primary}
              strokeWidth="7"
              strokeLinecap="round"
            />
            <rect x="20" y="90" width="18" height="44" rx="9" fill="#1E293B" stroke={theme.primary} strokeWidth="3" />
            <rect x="202" y="90" width="18" height="44" rx="9" fill="#1E293B" stroke={theme.primary} strokeWidth="3" />
          </g>
        );
      case 'glasses':
        return (
          <g stroke="#E2E8F0" strokeWidth="3" fill="rgba(56,189,248,0.08)">
            <rect x="56" y="82" width="52" height="40" rx="12" />
            <rect x="132" y="82" width="52" height="40" rx="12" />
            <line x1="108" y1="100" x2="132" y2="100" />
          </g>
        );
      case 'none':
      default:
        return (
          <g>
            <line x1="120" y1="48" x2="120" y2="26" stroke={theme.primary} strokeWidth="4" strokeLinecap="round" />
            <circle cx="120" cy="21" r="7" fill={theme.primary} />
          </g>
        );
    }
  };

  const moodText =
    mood === 'listening'
      ? 'Listening...'
      : mood === 'thinking'
      ? 'Thinking...'
      : mood === 'speaking'
      ? 'Speaking...'
      : outOfControl
      ? 'خارج السيطرة'
      : happyBoop
      ? 'Happy!'
      : 'Ready';

  return (
    <div className={`flex flex-col items-center justify-center ${compact ? 'gap-2' : 'gap-4'}`}>
      <div className="relative flex flex-col items-center">
        <button
          type="button"
          onClick={handleTapRobot}
          aria-label="Interact with AYA Robot Avatar"
          className="group relative focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-3xl transition-transform active:scale-95"
        >
          <div
            className="absolute inset-4 rounded-full blur-2xl transition-opacity duration-300 pointer-events-none"
            style={{
              backgroundColor: theme.glow,
              opacity: mood === 'idle' ? 0.55 : 0.95,
            }}
          />
          <svg
            viewBox="0 0 240 200"
            className={`${compact ? 'w-40 h-32' : 'w-60 h-52 sm:w-72 sm:h-60'} animate-aya-float relative z-10 drop-shadow-2xl`}
          >
            {renderAccessory()}
            {/* Robot Head Shell */}
            <rect
              x="36"
              y="48"
              width="168"
              height="128"
              rx="42"
              fill="#161C28"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="3"
            />
            {/* Inner Screen Faceplate */}
            <rect
              x="48"
              y="62"
              width="144"
              height="100"
              rx="30"
              fill="#0B0F17"
              stroke={theme.primary}
              strokeOpacity="0.35"
              strokeWidth="2"
            />
            {/* Cheeks */}
            <ellipse
              cx="66"
              cy="128"
              rx="9"
              ry="5"
              fill={theme.cheek}
              opacity={happyBoop || mood === 'speaking' ? 0.65 : 0.28}
            />
            <ellipse
              cx="174"
              cy="128"
              rx="9"
              ry="5"
              fill={theme.cheek}
              opacity={happyBoop || mood === 'speaking' ? 0.65 : 0.28}
            />
            {renderEyes()}
            {outOfControl && (
              <g stroke="#FB7185" strokeWidth="5" strokeLinecap="round">
                <line x1="62" y1="78" x2="98" y2="90" />
                <line x1="178" y1="78" x2="142" y2="90" />
              </g>
            )}
            {renderMouth()}
          </svg>
        </button>

        <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
          <span className="font-medium text-slate-200">{moodText}</span>
          {onToggleCustomizer && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onToggleCustomizer}
                className="text-sky-400 hover:text-sky-300 underline underline-offset-4 transition-colors cursor-pointer"
              >
                {showCustomizer ? 'Hide Style' : 'Customize Robot'}
              </button>
            </>
          )}
        </div>
      </div>

      {showCustomizer && onChangeConfig && (
        <div className="w-full max-w-md bg-[#131722] border border-white/10 rounded-2xl p-4 space-y-3 text-xs">
          <div>
            <p className="text-slate-400 mb-2 font-medium">Glow Color</p>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(COLOR_THEMES) as RobotColorId[]).map((colorKey) => (
                <button
                  key={colorKey}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, color: colorKey })}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    config.color === colorKey
                      ? 'border-white/40 bg-white/10 text-white'
                      : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-white'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{ backgroundColor: COLOR_THEMES[colorKey].primary }}
                  />
                  <span>{COLOR_THEMES[colorKey].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-slate-400 mb-2 font-medium">Eye Expression</p>
            <div className="flex flex-wrap gap-1.5">
              {EYE_OPTIONS.map((eye) => (
                <button
                  key={eye.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, eyeStyle: eye.id })}
                  className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    config.eyeStyle === eye.id
                      ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-white'
                  }`}
                >
                  {eye.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-slate-400 mb-2 font-medium">Accessory</p>
            <div className="flex flex-wrap gap-1.5">
              {ACCESSORY_OPTIONS.map((acc) => (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onChangeConfig({ ...config, accessory: acc.id })}
                  className={`px-3 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    config.accessory === acc.id
                      ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-white'
                  }`}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
