import { useMemo, useState } from 'react';
import { Download, Play, Search, Trash2 } from 'lucide-react';
import type { StudySession } from '../types';

interface SimulatorViewProps {
  sessions: StudySession[];
  onStartSession: (subject: string, durationMinutes: number, overrideSeconds?: number) => void;
  onDeleteSession: (id: string) => void;
  onOpenCodeExplorer: () => void;
}

const PRESETS = [25, 45, 60, 90];

export function SimulatorView({
  sessions,
  onStartSession,
  onDeleteSession,
  onOpenCodeExplorer,
}: SimulatorViewProps) {
  const [subject, setSubject] = useState<string>('الرياضيات');
  const [duration, setDuration] = useState<string>('45');
  const [validationError, setValidationError] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const todayMinutes = useMemo(() => {
    const today = new Date().toDateString();
    return sessions
      .filter((s) => new Date(s.startedAt).toDateString() === today)
      .reduce((acc, s) => acc + s.durationMinutes, 0);
  }, [sessions]);

  const totalMinutes = useMemo(
    () => sessions.reduce((acc, s) => acc + s.durationMinutes, 0),
    [sessions],
  );

  const filteredSessions = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sessions;
    return sessions.filter(
      (s) =>
        s.subject.toLowerCase().includes(query) ||
        s.exitReason.toLowerCase().includes(query),
    );
  }, [sessions, searchQuery]);

  const handleStart = (overrideSeconds?: number) => {
    const trimmed = subject.trim();
    if (!trimmed) {
      setValidationError('أدخل اسم المادة قبل بدء الجلسة.');
      return;
    }

    const parsed = Number.parseInt(duration.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 720) {
      setValidationError('أدخل مدة بين 1 و 720 دقيقة.');
      return;
    }

    setValidationError('');
    onStartSession(trimmed, overrideSeconds ? 1 : parsed, overrideSeconds);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(sessions, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'study_sessions.json';
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatDateTime = (iso: string): string => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}  ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
      {/* Right Docked Control Rail (matches MainWindow.xaml) */}
      <aside className="w-full lg:w-[324px] shrink-0 bg-[#141416] border-b lg:border-b-0 lg:border-l border-[#232328] flex flex-col justify-between">
        <div className="p-5 sm:p-6 space-y-5">
          <div>
            <p className="text-[11.5px] font-semibold text-[#71717A] mb-4">جلسة جديدة</p>

            <div className="space-y-4">
              <div>
                <label htmlFor="subject-input" className="block text-xs text-[#A1A1AA] mb-1.5">
                  اسم المادة
                </label>
                <input
                  id="subject-input"
                  type="text"
                  maxLength={80}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleStart();
                  }}
                  placeholder="مثال: الفيزياء"
                  className="w-full h-9 rounded-[6px] bg-[#0B0B0D] border border-[#33333A] px-3 text-[13px] text-[#F2F2F4] placeholder-[#52525B] focus:outline-none focus:border-[#A1A1AA] transition-colors"
                />
              </div>

              <div>
                <label htmlFor="duration-input" className="block text-xs text-[#A1A1AA] mb-1.5">
                  المدة (بالدقائق)
                </label>
                <input
                  id="duration-input"
                  type="number"
                  min={1}
                  max={720}
                  dir="ltr"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleStart();
                  }}
                  className="w-full h-9 rounded-[6px] bg-[#0B0B0D] border border-[#33333A] px-3 text-[13px] font-mono text-[#F2F2F4] text-right tabular-nums focus:outline-none focus:border-[#A1A1AA] transition-colors"
                />

                <div className="grid grid-cols-4 gap-1.5 mt-2.5">
                  {PRESETS.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => {
                        setDuration(String(minutes));
                        setValidationError('');
                      }}
                      className={`h-7 rounded-[5px] text-xs font-mono border transition-colors cursor-pointer ${
                        Number(duration) === minutes
                          ? 'bg-[#242429] border-[#52525B] text-[#F2F2F4] font-semibold'
                          : 'bg-[#0B0B0D] border-[#232328] text-[#A1A1AA] hover:text-[#F2F2F4] hover:border-[#33333A]'
                      }`}
                    >
                      {minutes}
                    </button>
                  ))}
                </div>
              </div>

              {validationError && (
                <p className="text-xs text-red-400">{validationError}</p>
              )}

              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={() => handleStart()}
                  className="w-full h-10 rounded-[6px] bg-[#F4F4F5] hover:bg-[#E4E4E7] active:bg-[#D4D4D8] text-[#0A0A0C] text-[13px] font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>بدء الجلسة</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleStart(6)}
                  className="w-full h-8 rounded-[5px] bg-[#1A1A1E] hover:bg-[#242429] border border-[#2C2C33] text-[#A1A1AA] hover:text-[#F2F2F4] text-xs font-medium transition-colors cursor-pointer"
                >
                  معاينة 6 ثوانٍ
                </button>
              </div>
            </div>

            <div className="border-t border-[#232328] mt-5 pt-4">
              <p className="text-[11px] font-semibold text-[#71717A] mb-2">
                المواقع المسموحة أثناء القفل
              </p>
              <p dir="ltr" className="text-[11.5px] font-mono text-[#A1A1AA] text-right leading-relaxed">
                Gemini · NotebookLM · AI Studio · YouTube
              </p>
              <p className="text-[11px] text-[#71717A] mt-2 leading-relaxed">
                يُقفل الجهاز بالكامل حتى يصل العداد إلى 00:00 دون خيار إلغاء مبكر.
              </p>
            </div>
          </div>
        </div>

        {/* Summary Metrics Footer */}
        <div className="border-t border-[#232328] bg-[#111114] px-5 sm:px-6 py-4 grid grid-cols-3 gap-3">
          <div>
            <p className="text-[11px] text-[#71717A]">اليوم (د)</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#F59E0B] leading-tight mt-0.5">
              {todayMinutes}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#71717A]">الجلسات</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#F2F2F4] leading-tight mt-0.5">
              {sessions.length}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#71717A]">الإجمالي (د)</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#F2F2F4] leading-tight mt-0.5">
              {totalMinutes}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Ledger Pane */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0F0F11]">
        {/* Toolbar */}
        <div className="h-[58px] shrink-0 px-5 sm:px-6 border-b border-[#232328] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-sm font-semibold text-[#F2F2F4] whitespace-nowrap">
              سجل الجلسات
            </h1>
            <span dir="ltr" className="text-xs font-mono text-[#71717A] truncate hidden sm:inline">
              study_sessions.json
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#71717A] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث..."
                className="w-36 sm:w-48 h-8 rounded-[5px] bg-[#0B0B0D] border border-[#232328] pr-8 pl-3 text-xs text-[#F2F2F4] placeholder-[#52525B] focus:outline-none focus:border-[#52525B]"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-1.5 h-8 px-3 rounded-[5px] bg-[#141416] hover:bg-[#1E1E22] border border-[#232328] text-xs text-[#D4D4D8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير JSON</span>
            </button>
          </div>
        </div>

        {/* Dense Table */}
        <div className="flex-1 min-h-[260px] overflow-auto">
          {filteredSessions.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center">
              <img
                src="/favicon.png"
                alt=""
                aria-hidden="true"
                className="w-11 h-11 opacity-45 mb-3.5"
              />
              <p className="text-[13px] font-medium text-[#A1A1AA]">
                {sessions.length === 0 ? 'لا توجد جلسات مسجلة' : 'لا توجد نتائج مطابقة'}
              </p>
              <p className="text-xs text-[#71717A] mt-1.5">
                {sessions.length === 0
                  ? 'أدخل اسم المادة والمدة من اللوحة الجانبية لبدء أول جلسة.'
                  : 'غيّر كلمة البحث لعرض الجلسات الأخرى.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-[#121214] z-10">
                <tr className="border-b border-[#232328] text-xs font-medium text-[#71717A]">
                  <th className="py-2.5 px-5 sm:px-6 whitespace-nowrap">التاريخ والوقت</th>
                  <th className="py-2.5 px-5 sm:px-6 whitespace-nowrap">المادة</th>
                  <th className="py-2.5 px-5 sm:px-6 whitespace-nowrap">المدة</th>
                  <th className="py-2.5 px-5 sm:px-6 whitespace-nowrap">الحالة</th>
                  <th className="py-2.5 px-4 w-10" aria-label="حذف" />
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="border-b border-[#1B1B20] hover:bg-[#17171B] transition-colors text-[13px] h-[42px]"
                  >
                    <td
                      dir="ltr"
                      className="px-5 sm:px-6 font-mono text-xs text-[#A1A1AA] text-right tabular-nums whitespace-nowrap"
                    >
                      {formatDateTime(session.startedAt)}
                    </td>
                    <td className="px-5 sm:px-6 font-medium text-[#F2F2F4]">
                      {session.subject}
                    </td>
                    <td className="px-5 sm:px-6 text-xs text-[#D4D4D8] tabular-nums whitespace-nowrap">
                      {session.durationMinutes} دقيقة
                      {session.extendedMinutes > 0 && (
                        <span className="text-[#71717A] mr-1.5">
                          (+{session.extendedMinutes})
                        </span>
                      )}
                    </td>
                    <td className="px-5 sm:px-6 text-xs text-[#71717A] whitespace-nowrap">
                      {session.exitReason}
                    </td>
                    <td className="px-3 text-left">
                      <button
                        type="button"
                        onClick={() => onDeleteSession(session.id)}
                        aria-label={`حذف جلسة ${session.subject}`}
                        className="p-1 rounded text-[#52525B] hover:text-red-400 hover:bg-[#2A1517] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Quiet Native Status Bar */}
        <footer className="h-8 shrink-0 px-5 sm:px-6 bg-[#0B0B0D] border-t border-[#232328] flex items-center justify-between gap-4 text-[11px] text-[#71717A]">
          <span dir="ltr" className="font-mono truncate">
            win-x64 · .NET 8.0 WPF · Chrome Default Profile
          </span>
          <button
            type="button"
            onClick={onOpenCodeExplorer}
            className="text-[#A1A1AA] hover:text-[#F2F2F4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            استعراض الكود المصدري
          </button>
        </footer>
      </section>
    </div>
  );
}
