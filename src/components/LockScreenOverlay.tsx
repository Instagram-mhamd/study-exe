import { useEffect, useRef, useState } from 'react';
import type { MathChallenge } from '../types';
import { playCompletionAlert } from '../utils/audio';
import { generateMathChallenge } from '../utils/mathChallenge';

interface LockScreenOverlayProps {
  subject: string;
  initialSeconds: number;
  initialMinutes: number;
  onFinishSession: (params: {
    durationMinutes: number;
    extendedMinutes: number;
    completedNormally: boolean;
    exitReason: 'مكتملة' | 'فك قفل طارئ';
  }) => void;
}

const ALLOWED_SITES = [
  { name: 'Gemini', url: 'https://gemini.google.com' },
  { name: 'NotebookLM', url: 'https://notebooklm.google.com' },
  { name: 'Google AI Studio', url: 'https://aistudio.google.com' },
] as const;

type AllowedSiteName = (typeof ALLOWED_SITES)[number]['name'];

export function LockScreenOverlay({
  subject,
  initialSeconds,
  initialMinutes,
  onFinishSession,
}: LockScreenOverlayProps) {
  const [targetEndMs, setTargetEndMs] = useState<number>(() => Date.now() + initialSeconds * 1000);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(initialSeconds);
  const [extendedMinutes, setExtendedMinutes] = useState<number>(0);
  const [timeUp, setTimeUp] = useState<boolean>(false);
  const [extraMinutesInput, setExtraMinutesInput] = useState<string>('15');
  const [extendError, setExtendError] = useState<string>('');

  const [activeSite, setActiveSite] = useState<AllowedSiteName>('Gemini');
  const [showEmergency, setShowEmergency] = useState<boolean>(false);
  const [challenge, setChallenge] = useState<MathChallenge | null>(null);
  const [mathInput, setMathInput] = useState<string>('');
  const [mathError, setMathError] = useState<string>('');
  const [shortcutNotice, setShortcutNotice] = useState<string>('');

  const startedAtRef = useRef<number>(Date.now());
  const timeUpPlayedRef = useRef<boolean>(false);
  const mathInputRef = useRef<HTMLInputElement | null>(null);
  const extraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const enterFullscreen = async () => {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Sandboxed iframes may block fullscreen API
      }
    };

    void enterFullscreen();

    return () => {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const blockedCombo =
        event.altKey ||
        event.metaKey ||
        event.key === 'F6' ||
        (event.ctrlKey && ['t', 'n', 'l', 'escape'].includes(key)) ||
        (event.ctrlKey && event.shiftKey && ['n', 'm'].includes(key));

      if (blockedCombo) {
        event.preventDefault();
        setShortcutNotice('تم حظر الاختصار (Win32 Low-Level Hook في تطبيق ويندوز).');
        window.setTimeout(() => setShortcutNotice(''), 2600);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

  useEffect(() => {
    if (timeUp) return;

    const tick = () => {
      const diffMs = targetEndMs - Date.now();
      if (diffMs <= 0) {
        setRemainingSeconds(0);
        setTimeUp(true);
        if (!timeUpPlayedRef.current) {
          timeUpPlayedRef.current = true;
          playCompletionAlert();
        }
        return;
      }
      setRemainingSeconds(Math.ceil(diffMs / 1000));
    };

    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [targetEndMs, timeUp]);

  useEffect(() => {
    if (timeUp) {
      window.setTimeout(() => extraInputRef.current?.select(), 50);
    }
  }, [timeUp]);

  useEffect(() => {
    if (showEmergency) {
      window.setTimeout(() => mathInputRef.current?.focus(), 50);
    }
  }, [showEmergency]);

  const formatTimer = (secs: number): string => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
  };

  const handleExtend = () => {
    const parsed = Number.parseInt(extraMinutesInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 360) {
      setExtendError('أدخل عدداً صحيحاً من 1 إلى 360 دقيقة.');
      extraInputRef.current?.focus();
      return;
    }

    setExtendError('');
    setExtendedMinutes((prev) => prev + parsed);
    setTargetEndMs(Date.now() + parsed * 60 * 1000);
    setRemainingSeconds(parsed * 60);
    timeUpPlayedRef.current = false;
    setTimeUp(false);
  };

  const handleFinishNormally = () => {
    onFinishSession({
      durationMinutes: initialMinutes + extendedMinutes,
      extendedMinutes,
      completedNormally: true,
      exitReason: 'مكتملة',
    });
  };

  const openEmergencyChallenge = () => {
    setChallenge(generateMathChallenge());
    setMathInput('');
    setMathError('');
    setShowEmergency(true);
  };

  const verifyChallenge = () => {
    if (!challenge) return;
    const parsed = Number.parseInt(mathInput.trim(), 10);
    if (Number.isFinite(parsed) && parsed === challenge.correctAnswer) {
      const elapsedMinutes = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
      onFinishSession({
        durationMinutes: elapsedMinutes,
        extendedMinutes,
        completedNormally: false,
        exitReason: 'فك قفل طارئ',
      });
      return;
    }

    setChallenge(generateMathChallenge());
    setMathInput('');
    setMathError('إجابة خاطئة — تم توليد مسألة جديدة.');
    mathInputRef.current?.focus();
  };

  const activeSiteObj = ALLOWED_SITES.find((s) => s.name === activeSite) ?? ALLOWED_SITES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0B0D] text-[#EDEDEF] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="شريط الدراسة المقفل"
    >
      {/* Topmost 45px Floating Graphite Bar (matches LockWindow.xaml) */}
      {!timeUp && !showEmergency && (
        <>
          <div className="h-[45px] w-full bg-[#111113] border-b border-[#26262A] px-3.5 flex items-center justify-between gap-4 shrink-0">
            {/* Timer & Subject */}
            <div className="flex items-center gap-3 min-w-0">
              <span
                dir="ltr"
                className="font-mono font-semibold text-base text-[#F4F4F5] tabular-nums whitespace-nowrap"
              >
                {formatTimer(remainingSeconds)}
              </span>
              <span className="h-4 w-px bg-[#2C2C32]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#A1A1AA] truncate max-w-[180px] sm:max-w-[260px]">
                {subject}
              </span>
            </div>

            {/* Segmented Site Switcher */}
            <div
              className="hidden sm:flex items-center bg-[#0B0B0D] border border-[#242428] rounded-[5px] p-0.5 shrink-0"
              dir="ltr"
            >
              {ALLOWED_SITES.map((site) => (
                <button
                  key={site.name}
                  type="button"
                  onClick={() => setActiveSite(site.name)}
                  className={`h-[26px] px-3 rounded-[4px] text-xs transition-colors whitespace-nowrap cursor-pointer ${
                    activeSite === site.name
                      ? 'bg-[#2C2C32] text-white font-semibold'
                      : 'text-[#A1A1AA] hover:text-[#EDEDEF] font-medium'
                  }`}
                >
                  {site.name}
                </button>
              ))}
            </div>

            {/* Subtle Emergency Trigger */}
            <button
              type="button"
              onClick={openEmergencyChallenge}
              className="h-7 px-3 rounded-[4px] border border-[#2A2A2E] hover:bg-[#2A1517] hover:border-[#5C282B] text-[#A1A1AA] hover:text-[#FCA5A5] text-[11.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              فك قفل طارئ
            </button>
          </div>

          {/* Mobile switcher row when screen < 640px */}
          <div
            className="sm:hidden flex items-center justify-center gap-1 py-2 px-3 bg-[#141416] border-b border-[#26262A]"
            dir="ltr"
          >
            {ALLOWED_SITES.map((site) => (
              <button
                key={site.name}
                type="button"
                onClick={() => setActiveSite(site.name)}
                className={`h-7 px-2.5 rounded-[4px] text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                  activeSite === site.name
                    ? 'bg-[#2C2C32] text-white font-semibold'
                    : 'text-[#A1A1AA]'
                }`}
              >
                {site.name}
              </button>
            ))}
          </div>

          {/* Simulated Chrome App Viewport Area */}
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0D0D0F]">
            <p className="text-sm font-medium text-[#EDEDEF]">{activeSiteObj.name}</p>
            <code
              dir="ltr"
              className="mt-3 text-xs font-mono text-[#A1A1AA] bg-[#141416] border border-[#26262A] rounded-[5px] px-4 py-2.5 max-w-full overflow-x-auto"
            >
              chrome.exe --profile-directory="Default" --app="{activeSiteObj.url}"
            </code>
            <p className="text-xs text-[#71717A] mt-4 max-w-md leading-relaxed">
              تُفتح نافذة Google Chrome الحقيقية بالملف الشخصي Default أسفل هذا الشريط مباشرة، مع مراقبة النوافذ كل 500ms وحظر اختصارات Chrome والنظام.
            </p>
            {shortcutNotice && (
              <p className="text-xs text-[#D4D4D8] mt-4 border border-[#34343A] bg-[#161618] px-3.5 py-1.5 rounded-[5px]">
                {shortcutNotice}
              </p>
            )}
          </div>
        </>
      )}

      {/* End-of-Timer Overlay */}
      {timeUp && !showEmergency && (
        <div className="flex-1 flex items-center justify-center p-6 bg-[#0B0B0D]">
          <div className="w-full max-w-[440px] rounded-[6px] bg-[#141416] border border-[#2A2A2E] p-7">
            <h2 className="text-lg font-semibold text-[#EDEDEF]">انتهى وقت الجلسة</h2>
            <p className="text-[13px] text-[#A1A1AA] mt-1.5 pb-5 border-b border-[#242428]">
              أتممت {initialMinutes + extendedMinutes} دقيقة في مادة «{subject}».
            </p>

            <div className="pt-5">
              <label
                htmlFor="extra-minutes-input"
                className="block text-xs text-[#A1A1AA] mb-2"
              >
                تمديد الوقت (دقائق إضافية)
              </label>
              <div className="flex items-stretch gap-2">
                <input
                  ref={extraInputRef}
                  id="extra-minutes-input"
                  type="number"
                  min={1}
                  max={360}
                  dir="ltr"
                  value={extraMinutesInput}
                  onChange={(e) => setExtraMinutesInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleExtend();
                  }}
                  className="flex-1 h-9 rounded-[5px] bg-[#0D0D0F] border border-[#34343A] px-3 text-sm font-mono text-[#EDEDEF] text-right tabular-nums focus:outline-none focus:border-[#A1A1AA]"
                />
                <button
                  type="button"
                  onClick={handleExtend}
                  className="h-9 px-5 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#0B0B0D] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تمديد
                </button>
              </div>
              {extendError && (
                <p className="text-xs text-red-400 mt-2">{extendError}</p>
              )}
            </div>

            <button
              type="button"
              onClick={handleFinishNormally}
              className="w-full h-9 mt-5 rounded-[5px] bg-[#1C1C1F] hover:bg-[#252529] border border-[#34343A] text-[#EDEDEF] text-xs font-medium transition-colors cursor-pointer"
            >
              إنهاء وحفظ الجلسة
            </button>
          </div>
        </div>
      )}

      {/* Emergency Math Unlock Overlay */}
      {showEmergency && challenge && (
        <div className="flex-1 flex items-center justify-center p-6 bg-[#0B0B0D]">
          <div className="w-full max-w-[410px] rounded-[6px] bg-[#141416] border border-[#2A2A2E] p-7">
            <h2 className="text-base font-semibold text-[#EDEDEF]">فك القفل الطارئ</h2>
            <p className="text-xs text-[#A1A1AA] mt-1.5 mb-5">
              أدخل الناتج الصحيح للمسألة التالية. أي إجابة خاطئة تولّد مسألة جديدة.
            </p>

            <div className="rounded-[5px] bg-[#0D0D0F] border border-[#26262A] py-4 px-4 mb-3.5">
              <p
                dir="ltr"
                className="text-2xl font-semibold font-mono text-[#F4F4F5] text-center tabular-nums"
              >
                {challenge.expression} = ?
              </p>
            </div>

            <input
              ref={mathInputRef}
              type="number"
              dir="ltr"
              value={mathInput}
              onChange={(e) => setMathInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') verifyChallenge();
              }}
              placeholder="الناتج"
              className="w-full h-10 rounded-[5px] bg-[#0D0D0F] border border-[#34343A] px-3 text-base font-mono text-[#EDEDEF] text-center tabular-nums focus:outline-none focus:border-[#A1A1AA]"
            />

            <p className="text-xs text-red-400 text-center min-h-[18px] mt-2 mb-4">
              {mathError}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={verifyChallenge}
                className="h-9 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#0B0B0D] text-xs font-semibold transition-colors cursor-pointer"
              >
                تأكيد
              </button>
              <button
                type="button"
                onClick={() => setShowEmergency(false)}
                className="h-9 rounded-[5px] bg-[#1C1C1F] hover:bg-[#252529] border border-[#34343A] text-[#EDEDEF] text-xs font-medium transition-colors cursor-pointer"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
