import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { playCompletionAlert } from '../utils/audio';

interface LockScreenOverlayProps {
  subject: string;
  initialSeconds: number;
  initialMinutes: number;
  onFinishSession: (params: {
    durationMinutes: number;
    extendedMinutes: number;
  }) => void;
}

const ALLOWED_SITES = [
  { name: 'Gemini', url: 'https://gemini.google.com' },
  { name: 'NotebookLM', url: 'https://notebooklm.google.com' },
  { name: 'AI Studio', url: 'https://aistudio.google.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
] as const;

type AllowedSiteName = (typeof ALLOWED_SITES)[number]['name'];

const EXTEND_PRESETS = [15, 30, 45];

export function LockScreenOverlay({
  subject,
  initialSeconds,
  initialMinutes,
  onFinishSession,
}: LockScreenOverlayProps) {
  const [segmentStartMs, setSegmentStartMs] = useState<number>(() => Date.now());
  const [targetEndMs, setTargetEndMs] = useState<number>(() => Date.now() + initialSeconds * 1000);
  const [remainingSeconds, setRemainingSeconds] = useState<number>(initialSeconds);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [extendedMinutes, setExtendedMinutes] = useState<number>(0);
  const [timeUp, setTimeUp] = useState<boolean>(false);
  const [extraMinutesInput, setExtraMinutesInput] = useState<string>('15');
  const [extendError, setExtendError] = useState<string>('');

  const [activeSite, setActiveSite] = useState<AllowedSiteName>('Gemini');
  const [visitedSites, setVisitedSites] = useState<Set<AllowedSiteName>>(() => new Set(['Gemini']));
  const [shortcutNotice, setShortcutNotice] = useState<string>('');

  const timeUpPlayedRef = useRef<boolean>(false);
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
      const now = Date.now();
      const totalMs = Math.max(1000, targetEndMs - segmentStartMs);
      const diffMs = targetEndMs - now;

      if (diffMs <= 0) {
        setRemainingSeconds(0);
        setProgressPct(100);
        setTimeUp(true);
        if (!timeUpPlayedRef.current) {
          timeUpPlayedRef.current = true;
          playCompletionAlert();
        }
        return;
      }

      setProgressPct(Math.min(100, Math.max(0, ((now - segmentStartMs) / totalMs) * 100)));
      setRemainingSeconds(Math.ceil(diffMs / 1000));
    };

    tick();
    const interval = window.setInterval(tick, 200);
    return () => window.clearInterval(interval);
  }, [segmentStartMs, targetEndMs, timeUp]);

  useEffect(() => {
    if (timeUp) {
      window.setTimeout(() => extraInputRef.current?.select(), 50);
    }
  }, [timeUp]);

  const formatTimer = (secs: number): string => {
    const hrs = Math.floor(secs / 3600);
    const mins = Math.floor((secs % 3600) / 60);
    const rem = secs % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
  };

  const handleSelectSite = (site: AllowedSiteName) => {
    setActiveSite(site);
    setVisitedSites((prev) => {
      const next = new Set(prev);
      next.add(site);
      return next;
    });
  };

  const handleExtend = () => {
    const parsed = Number.parseInt(extraMinutesInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 360) {
      setExtendError('أدخل عدداً صحيحاً من 1 إلى 360 دقيقة.');
      extraInputRef.current?.focus();
      return;
    }

    const now = Date.now();
    setExtendError('');
    setExtendedMinutes((prev) => prev + parsed);
    setSegmentStartMs(now);
    setTargetEndMs(now + parsed * 60 * 1000);
    setRemainingSeconds(parsed * 60);
    setProgressPct(0);
    timeUpPlayedRef.current = false;
    setTimeUp(false);
  };

  const handleFinishNormally = () => {
    onFinishSession({
      durationMinutes: initialMinutes + extendedMinutes,
      extendedMinutes,
    });
  };

  const activeSiteObj = ALLOWED_SITES.find((s) => s.name === activeSite) ?? ALLOWED_SITES[0];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0A0A0C] text-[#F2F2F4] select-none"
      role="dialog"
      aria-modal="true"
      aria-label="شريط الدراسة المقفل"
    >
      {!timeUp ? (
        <>
          {/* Topmost 45px Floating Bar (NO emergency unlock) */}
          <div className="h-[45px] w-full bg-[#0F0F11] flex flex-col shrink-0">
            <div className="flex-1 px-3.5 flex items-center justify-between gap-4">
              {/* Brand Icon + Timer + Subject */}
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/favicon.png"
                  alt=""
                  aria-hidden="true"
                  className="w-5 h-5 rounded-[4px] shrink-0"
                />
                <span
                  dir="ltr"
                  className="font-mono font-semibold text-base text-[#F4F4F5] tabular-nums whitespace-nowrap"
                >
                  {formatTimer(remainingSeconds)}
                </span>
                <span className="h-3.5 w-px bg-[#2A2A31]" aria-hidden="true" />
                <span className="text-xs font-medium text-[#A1A1AA] truncate max-w-[160px] sm:max-w-[260px]">
                  {subject}
                </span>
              </div>

              {/* Segmented 4-Site Switcher */}
              <div
                className="hidden sm:flex items-center bg-[#09090B] border border-[#232328] rounded-[5px] p-0.5 shrink-0"
                dir="ltr"
              >
                {ALLOWED_SITES.map((site) => (
                  <button
                    key={site.name}
                    type="button"
                    onClick={() => handleSelectSite(site.name)}
                    className={`h-[26px] px-3 rounded-[4px] text-xs transition-colors whitespace-nowrap cursor-pointer ${
                      activeSite === site.name
                        ? 'bg-[#2A2A31] text-white font-semibold'
                        : 'text-[#A1A1AA] hover:text-[#F2F2F4] font-medium'
                    }`}
                  >
                    {site.name}
                  </button>
                ))}
              </div>

              {/* Quiet Locked Status (No Emergency Bypass) */}
              <div className="flex items-center gap-1.5 text-[11.5px] text-[#71717A] whitespace-nowrap shrink-0">
                <Lock className="w-3 h-3" />
                <span>جلسة مقفلة</span>
              </div>
            </div>

            {/* Edge-to-edge 2px live progress hairline */}
            <div className="h-[2px] w-full bg-[#1E1E22] overflow-hidden">
              <div
                className="h-full bg-[#F59E0B] transition-[width] duration-200 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Mobile switcher row when screen < 640px */}
          <div
            className="sm:hidden flex items-center justify-center gap-1 py-2 px-3 bg-[#141416] border-b border-[#232328]"
            dir="ltr"
          >
            {ALLOWED_SITES.map((site) => (
              <button
                key={site.name}
                type="button"
                onClick={() => handleSelectSite(site.name)}
                className={`h-7 px-2.5 rounded-[4px] text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
                  activeSite === site.name
                    ? 'bg-[#2A2A31] text-white font-semibold'
                    : 'text-[#A1A1AA]'
                }`}
              >
                {site.name}
              </button>
            ))}
          </div>

          {/* Simulated Single-Instance Chrome App Viewport */}
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0B0B0D]">
            <p className="text-sm font-semibold text-[#F2F2F4]">{activeSiteObj.name}</p>
            <code
              dir="ltr"
              className="mt-3 text-xs font-mono text-[#A1A1AA] bg-[#141416] border border-[#232328] rounded-[6px] px-4 py-2.5 max-w-full overflow-x-auto"
            >
              chrome.exe --profile-directory="Default" --app="{activeSiteObj.url}"
            </code>
            <p className="text-xs text-[#71717A] mt-4 max-w-md leading-relaxed">
              تُفتح نافذة واحدة لكل موقع وتبقى محفوظة عند التنقل بينها دون إعادة تحميل (النوافذ المفتوحة حالياً في المعاينة: {visitedSites.size}/4).
            </p>
            {shortcutNotice && (
              <p className="text-xs text-[#D4D4D8] mt-4 border border-[#33333A] bg-[#141416] px-3.5 py-1.5 rounded-[5px]">
                {shortcutNotice}
              </p>
            )}
          </div>
        </>
      ) : (
        /* End-of-Timer Overlay (ONLY way to finish or extend) */
        <div className="flex-1 flex items-center justify-center p-6 bg-[#0A0A0C]">
          <div className="w-full max-w-[440px] rounded-[8px] bg-[#141416] border border-[#2A2A30] p-7">
            <img
              src="/favicon.png"
              alt=""
              aria-hidden="true"
              className="w-10 h-10 mb-4"
            />
            <h2 className="text-xl font-semibold text-[#F2F2F4]">انتهى وقت الجلسة</h2>
            <p className="text-[13px] text-[#A1A1AA] mt-1.5 pb-5 border-b border-[#232328]">
              أتممت {initialMinutes + extendedMinutes} دقيقة في مادة «{subject}». اختر تمديد الوقت أو إنهاء وحفظ الجلسة.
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
                  className="flex-1 h-9 rounded-[6px] bg-[#0B0B0D] border border-[#33333A] px-3 text-sm font-mono text-[#F2F2F4] text-right tabular-nums focus:outline-none focus:border-[#A1A1AA]"
                />
                <button
                  type="button"
                  onClick={handleExtend}
                  className="h-9 px-5 rounded-[6px] bg-[#F4F4F5] hover:bg-[#E4E4E7] text-[#0A0A0C] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  تمديد
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 mt-2.5">
                {EXTEND_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setExtraMinutesInput(String(m));
                      setExtendError('');
                    }}
                    className="h-7 rounded-[5px] bg-[#0B0B0D] hover:bg-[#1E1E22] border border-[#232328] text-xs text-[#A1A1AA] hover:text-[#F2F2F4] transition-colors cursor-pointer"
                  >
                    +{m} د
                  </button>
                ))}
              </div>

              {extendError && (
                <p className="text-xs text-red-400 mt-2">{extendError}</p>
              )}
            </div>

            <button
              type="button"
              onClick={handleFinishNormally}
              className="w-full h-10 mt-5 rounded-[6px] bg-[#1A1A1E] hover:bg-[#242429] border border-[#33333A] text-[#F2F2F4] text-xs font-medium transition-colors cursor-pointer"
            >
              إنهاء وحفظ الجلسة
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
