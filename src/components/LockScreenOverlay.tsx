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

  const [showEmergency, setShowEmergency] = useState<boolean>(false);
  const [challenge, setChallenge] = useState<MathChallenge | null>(null);
  const [mathInput, setMathInput] = useState<string>('');
  const [mathError, setMathError] = useState<string>('');
  const [shortcutNotice, setShortcutNotice] = useState<string>('');

  const startedAtRef = useRef<number>(Date.now());
  const timeUpPlayedRef = useRef<boolean>(false);
  const mathInputRef = useRef<HTMLInputElement | null>(null);
  const extraInputRef = useRef<HTMLInputElement | null>(null);

  // Attempt native browser fullscreen gracefully inside preview sandbox
  useEffect(() => {
    const enterFullscreen = async () => {
      try {
        if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Sandboxed iframes may block fullscreen API; fixed black overlay covers viewport regardless
      }
    };

    void enterFullscreen();

    return () => {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, []);

  // Intercept common shortcuts inside web preview to mirror Win32 hook feedback
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const blockedCombo =
        event.altKey ||
        event.metaKey ||
        (event.ctrlKey && event.key === 'Escape') ||
        (event.altKey && event.key.toLowerCase() === 'f4');

      if (blockedCombo) {
        event.preventDefault();
        setShortcutNotice('تم اعتراض الاختصار في المعاينة (في ملف .exe يُعطّل على مستوى Win32 API).');
        window.setTimeout(() => setShortcutNotice(''), 2600);
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);

  // Drift-free countdown timer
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

    // Wrong answer immediately regenerates a brand-new problem
    setChallenge(generateMathChallenge());
    setMathInput('');
    setMathError('إجابة خاطئة — تم تغيير المسألة الرياضية فوراً.');
    mathInputRef.current?.focus();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black text-[#F8FAFC] p-6 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="شاشة القفل الصارم"
    >
      {/* Active Countdown View */}
      {!timeUp && !showEmergency && (
        <div className="flex flex-col items-center text-center max-w-2xl w-full">
          <p className="text-xl md:text-2xl font-medium text-[#94A3B8] mb-5">{subject}</p>
          <p
            dir="ltr"
            className="font-mono font-bold tracking-tight text-white tabular-nums leading-none text-7xl sm:text-8xl md:text-[128px]"
          >
            {formatTimer(remainingSeconds)}
          </p>
          <p className="text-sm text-[#64748B] mt-7">
            وضع التركيز الصارم مفعّل — استمر حتى وصول العداد إلى 00:00
          </p>
          {shortcutNotice && (
            <p className="text-xs text-[#94A3B8] mt-4 border border-[#1E293B] bg-[#0B0F17] px-4 py-2 rounded-lg">
              {shortcutNotice}
            </p>
          )}
        </div>
      )}

      {/* End-of-Timer Options (strictly 2 options) */}
      {timeUp && !showEmergency && (
        <div className="w-full max-w-lg rounded-2xl bg-[#0C111A] border border-[#1E293B] p-8 sm:p-9">
          <h2 className="text-2xl sm:text-3xl font-bold text-white text-center">
            انتهى وقت الجلسة
          </h2>
          <p className="text-sm sm:text-base text-[#94A3B8] text-center mt-2.5 mb-7">
            أتممت {initialMinutes + extendedMinutes} دقيقة في مادة «{subject}». اختر إجراءً للمتابعة:
          </p>

          <div className="rounded-xl bg-[#090D14] border border-[#1E293B] p-5 mb-4">
            <label
              htmlFor="extra-minutes-input"
              className="block text-sm font-semibold text-[#F1F5F9] mb-3"
            >
              إضافة وقت إضافي
            </label>
            <div className="flex items-stretch gap-3">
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
                className="flex-1 rounded-lg bg-[#05080D] border border-[#2C3950] px-4 py-2.5 text-base font-mono text-white text-right tabular-nums focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleExtend}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                تمديد الجلسة
              </button>
            </div>
            {extendError && (
              <p className="text-xs text-red-300 mt-2.5">{extendError}</p>
            )}
          </div>

          <button
            type="button"
            onClick={handleFinishNormally}
            className="w-full py-3 rounded-lg bg-[#151C29] hover:bg-[#1C2536] border border-[#2C3950] text-[#F1F5F9] text-sm font-semibold transition-colors cursor-pointer"
          >
            إنهاء وحفظ الجلسة
          </button>
        </div>
      )}

      {/* Emergency Math Unlock Panel */}
      {showEmergency && challenge && (
        <div className="w-full max-w-md rounded-2xl bg-[#0C111A] border border-[#334155] p-8">
          <h2 className="text-xl font-bold text-white text-center">فك القفل الطارئ</h2>
          <p className="text-xs sm:text-sm text-[#94A3B8] text-center mt-2 mb-6 leading-relaxed">
            أدخل الناتج الصحيح للمسألة الرياضية لفتح القفل. أي إجابة خاطئة تولّد مسألة جديدة فوراً.
          </p>

          <div className="rounded-xl bg-[#05070B] border border-[#1E293B] py-5 px-4 mb-5">
            <p
              dir="ltr"
              className="text-3xl font-bold font-mono text-white text-center tabular-nums"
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
            className="w-full rounded-lg bg-[#05080D] border border-[#2C3950] px-4 py-3 text-xl font-mono text-white text-center tabular-nums focus:outline-none focus:border-blue-500"
          />

          <p className="text-xs text-red-300 text-center min-h-[20px] mt-3 mb-5">
            {mathError}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={verifyChallenge}
              className="py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              تأكيد
            </button>
            <button
              type="button"
              onClick={() => setShowEmergency(false)}
              className="py-2.5 px-4 rounded-lg bg-[#151C29] hover:bg-[#1C2536] border border-[#2C3950] text-[#F1F5F9] text-sm font-medium transition-colors cursor-pointer"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

      {/* Subtle corner Emergency Unlock Trigger */}
      {!timeUp && !showEmergency && (
        <button
          type="button"
          onClick={openEmergencyChallenge}
          className="fixed bottom-6 left-6 px-3.5 py-2 rounded-md border border-[#1E293B] hover:border-[#475569] text-[#64748B] hover:text-[#CBD5E1] text-xs transition-colors whitespace-nowrap cursor-pointer"
        >
          فك قفل طارئ
        </button>
      )}
    </div>
  );
}
