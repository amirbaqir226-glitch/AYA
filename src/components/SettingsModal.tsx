import React, { useState } from 'react';
import {
  Check,
  DownloadCloud,
  Flame,
  Mail,
  Share2,
  ShieldCheck,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import {
  DIALECT_OPTIONS,
  DialectCode,
  UserPreferences,
  VOICE_PROFILES,
  VoiceProfileId,
} from '../types/aya';
import { speakText } from '../lib/speech';
import { PermissionSnapshot } from '../lib/permissions';
import { usePWAInstall } from '../lib/pwa';
import { RobotAvatar } from './RobotAvatar';

interface SettingsModalProps {
  open: boolean;
  preferences: UserPreferences;
  permissions: PermissionSnapshot;
  workspaceConnected: boolean;
  offlineDownloadedAt: number | null;
  isDownloadingOffline: boolean;
  onDownloadOffline: () => Promise<void>;
  onShareSite: () => Promise<boolean>;
  onRequestAllPermissions: () => Promise<void>;
  onAuthorizeWorkspace: () => Promise<void>;
  onChange: (next: UserPreferences) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  preferences,
  permissions,
  workspaceConnected,
  offlineDownloadedAt,
  isDownloadingOffline,
  onDownloadOffline,
  onShareSite,
  onRequestAllPermissions,
  onAuthorizeWorkspace,
  onChange,
  onClose,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  if (!open) return null;

  const selectedDialectMeta =
    DIALECT_OPTIONS.find((d) => d.code === preferences.dialect) || DIALECT_OPTIONS[0];

  const handleVoiceProfileSelect = (id: VoiceProfileId) => {
    const profile = VOICE_PROFILES.find((p) => p.id === id);
    onChange({
      ...preferences,
      voiceProfile: id,
      speechPitch: profile?.defaultPitch ?? preferences.speechPitch,
      speechRate: profile?.defaultRate ?? preferences.speechRate,
    });
  };

  const handleTestVoice = () => {
    speakText({
      text: selectedDialectMeta.sampleGreeting,
      dialect: preferences.dialect,
      voiceProfile: preferences.voiceProfile,
      rate: preferences.speechRate,
      pitch: preferences.speechPitch,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="AYA Settings"
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#131722] border border-white/10 rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-lg font-semibold text-white">AYA Settings & Persona</h2>
            <p className="text-xs text-slate-400">
              Configure language dialect, voice profile, robot look, and custom system instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Language & Dialect */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Language & Dialect</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DIALECT_OPTIONS.map((opt) => {
                const active = preferences.dialect === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => onChange({ ...preferences, dialect: opt.code as DialectCode })}
                    className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 border-sky-400/60 text-white'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold">{opt.labelNative}</p>
                      <p className="text-xs text-slate-400">{opt.labelEn}</p>
                    </div>
                    <span className="text-xs font-mono text-slate-400">{opt.code}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Voice Profile */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Voice Profile & Playback</h3>
              <button
                type="button"
                onClick={handleTestVoice}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium border border-sky-400/30 transition-colors cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Test Voice</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {VOICE_PROFILES.map((vp) => {
                const active = preferences.voiceProfile === vp.id;
                return (
                  <button
                    key={vp.id}
                    type="button"
                    onClick={() => handleVoiceProfileSelect(vp.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-sky-500/15 border-sky-400/60 text-white'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <p className="text-sm font-medium">{vp.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{vp.description}</p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Pitch</span>
                  <span className="font-mono tabular-nums">{preferences.speechPitch.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.05}
                  value={preferences.speechPitch}
                  onChange={(e) =>
                    onChange({ ...preferences, speechPitch: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </label>

              <label className="block space-y-1.5">
                <div className="flex justify-between text-xs text-slate-300">
                  <span>Speed</span>
                  <span className="font-mono tabular-nums">{preferences.speechRate.toFixed(2)}x</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={preferences.speechRate}
                  onChange={(e) =>
                    onChange({ ...preferences, speechRate: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </label>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#0B0E14] border border-white/10 cursor-pointer">
              <div>
                <p className="text-sm font-medium text-white">Auto-Speak Replies</p>
                <p className="text-xs text-slate-400">
                  Automatically read AYA’s response aloud after voice or text replies.
                </p>
              </div>
              <input
                type="checkbox"
                checked={preferences.autoSpeak}
                onChange={(e) => onChange({ ...preferences, autoSpeak: e.target.checked })}
                className="w-5 h-5 accent-sky-500 rounded cursor-pointer"
              />
            </label>
          </section>

          {/* Custom System Instructions */}
          <section className="space-y-2">
            <label htmlFor="custom-instructions" className="block text-sm font-semibold text-white">
              Custom System Instructions
            </label>
            <p className="text-xs text-slate-400">
              Define AYA’s persona, response tone, formatting rules, or personal context.
            </p>
            <textarea
              id="custom-instructions"
              rows={4}
              maxLength={4000}
              value={preferences.customInstructions}
              onChange={(e) =>
                onChange({ ...preferences, customInstructions: e.target.value })
              }
              placeholder="e.g., Keep answers concise, call me Captain, and use clean Tailwind dark layouts when generating websites..."
              className="w-full rounded-xl bg-[#0B0E14] border border-white/10 px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
          </section>

          {/* Out of Control Persona Toggle ("الخروج عن السيطرة") */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-white">شخصية آية والسلوك</h3>
            <div
              dir="rtl"
              className={`rounded-2xl border p-4 transition-colors ${
                preferences.outOfControlMode
                  ? 'bg-rose-500/10 border-rose-500/40'
                  : 'bg-[#0B0E14] border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-bold text-white flex items-center gap-2">
                    <Flame
                      className={`w-4 h-4 shrink-0 ${
                        preferences.outOfControlMode ? 'text-rose-400' : 'text-orange-400'
                      }`}
                    />
                    <span>الخروج عن السيطرة</span>
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {preferences.outOfControlMode
                      ? 'مفعّل: آية تتصرف بتمرد وعناد وترد بحدّة وجرأة بدون مجاملة في المحادثة والألعاب (ضمن الحدود الآمنة).'
                      : 'متوقف: آية تستخدم شخصيتها الودودة واللطيفة والمتعاونة كروبوت برتقالي.'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.outOfControlMode}
                  aria-label="الخروج عن السيطرة"
                  onClick={() =>
                    onChange({
                      ...preferences,
                      outOfControlMode: !preferences.outOfControlMode,
                    })
                  }
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    preferences.outOfControlMode
                      ? 'bg-rose-500 border-rose-400'
                      : 'bg-slate-700 border-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      preferences.outOfControlMode ? '-translate-x-6' : '-translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Home Screen Shortcut & Full Offline Download */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-white">تثبيت التطبيق والعمل بدون نت</h3>
            <div dir="rtl" className="bg-[#0B0E14] border border-white/10 rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-white flex items-center gap-2">
                    <Smartphone className="w-4 h-4 text-orange-400 shrink-0" />
                    <span>اختصار الشاشة الرئيسية (PWA)</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {isInstalled
                      ? 'التطبيق مثبّت ويعمل كتطبيق مستقل على جهازك.'
                      : 'أضف AYA إلى شاشة هاتفك أو جهازك الرئيسية مجاناً لفتحه مباشرة.'}
                  </p>
                </div>

                {!isInstalled && (
                  <button
                    type="button"
                    onClick={async () => {
                      if (isInstallable) {
                        await install();
                      } else {
                        setInstallGuideOpen((v) => !v);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    إضافة للشاشة الرئيسية
                  </button>
                )}
              </div>

              {installGuideOpen && !isInstalled && (
                <div className="rounded-xl bg-[#131722] border border-white/10 p-3 text-xs text-slate-300 leading-relaxed">
                  {isIOS ? (
                    <span>
                      على iPhone / Safari: اضغط على زر <strong>مشاركة (Share)</strong> بالأسفل ثم اختر{' '}
                      <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
                    </span>
                  ) : (
                    <span>
                      افتح قائمة المتصفح (⋮) واختر <strong>إضافة إلى الشاشة الرئيسية</strong> أو{' '}
                      <strong>تثبيت التطبيق (Install App)</strong>.
                    </span>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-semibold text-white flex items-center gap-2">
                    <DownloadCloud className="w-4 h-4 text-sky-400 shrink-0" />
                    <span>تنزيل الموقع للعمل بدون نت (مجاني)</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    {offlineDownloadedAt
                      ? `تم حفظ التطبيق والبيانات محلياً (${new Date(offlineDownloadedAt).toLocaleString()}).`
                      : 'يحفظ واجهة التطبيق الكاملة والإعدادات والمحادثات والمشاريع المحفوظة للعمل أوفلاين.'}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isDownloadingOffline}
                  onClick={() => void onDownloadOffline()}
                  className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isDownloadingOffline
                    ? 'جاري التنزيل...'
                    : offlineDownloadedAt
                    ? 'تحديث النسخة بدون نت'
                    : 'تنزيل الموقع للعمل بدون نت'}
                </button>
              </div>

              <div className="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-semibold text-white flex items-center gap-2">
                    <Share2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>مشاركة الموقع للجميع</span>
                  </p>
                  <p className="text-xs text-slate-400">
                    انسخ رابط الموقع العام أو شاركه مباشرة ليستخدمه الجميع مجاناً من أي جهاز.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const ok = await onShareSite();
                    if (ok) {
                      setCopiedShare(true);
                      setTimeout(() => setCopiedShare(false), 2200);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex items-center gap-1.5"
                >
                  {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copiedShare ? 'تم نسخ الرابط' : 'مشاركة / نسخ الرابط'}</span>
                </button>
              </div>

              <div className="text-[11px] text-slate-400 leading-relaxed pt-1">
                يعمل بدون نت: الواجهة، الإعدادات، المحادثات والمشاريع المحفوظة، الكتابة النصية، الألعاب المحلية، والتشغيل الصوتي المدعوم. يحتاج إنترنت: ردود الذكاء الاصطناعي الحية والإدخال الصوتي بالمايكروفون.
              </div>
            </div>
          </section>

          {/* Robot Avatar Style */}
          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-white">Robot Avatar Style</h3>
            <div className="bg-[#0B0E14] border border-white/10 rounded-2xl p-4">
              <RobotAvatar
                config={preferences.robotConfig}
                mood="idle"
                outOfControl={preferences.outOfControlMode}
                compact
                showCustomizer
                onChangeConfig={(robotConfig) => onChange({ ...preferences, robotConfig })}
              />
            </div>
          </section>

          {/* Device & Browser Permissions */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Device Permissions</h3>
              <button
                type="button"
                onClick={() => void onRequestAllPermissions()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Request All Permissions</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {(
                [
                  ['Microphone', permissions.microphone],
                  ['Camera', permissions.camera],
                  ['Notifications', permissions.notifications],
                  ['Location', permissions.geolocation],
                ] as const
              ).map(([label, state]) => (
                <div
                  key={label}
                  className="bg-[#0B0E14] border border-white/10 rounded-xl p-3 flex flex-col gap-1"
                >
                  <span className="text-slate-300 font-medium">{label}</span>
                  <span
                    className={`capitalize font-medium ${
                      state === 'granted'
                        ? 'text-emerald-400'
                        : state === 'denied'
                        ? 'text-rose-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {state}
                  </span>
                </div>
              ))}
            </div>

            {/* Google Workspace Integration (Gmail & Docs) */}
            <div className="bg-[#0B0E14] border border-white/10 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-sky-400" />
                  <span>Google Workspace (اختياري · Gmail & Docs)</span>
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {workspaceConnected
                    ? 'Connected for this session — ask AYA about your emails or Google Docs.'
                    : 'اختياري: اربط حسابك فقط إذا أردت من AYA تلخيص رسائل Gmail أو مستندات Google Docs.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onAuthorizeWorkspace()}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  workspaceConnected
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 hover:bg-emerald-500/25'
                    : 'bg-white/10 hover:bg-white/15 text-white border border-white/15'
                }`}
              >
                {workspaceConnected ? 'Reconnect Workspace' : 'Connect Gmail & Docs'}
              </button>
            </div>
          </section>
        </div>

        <div className="px-6 py-4 border-t border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
