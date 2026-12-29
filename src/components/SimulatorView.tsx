import { useMemo, useState } from 'react';
import { Download, Search, Trash2 } from 'lucide-react';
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
      <aside className="w-full lg:w-[300px] shrink-0 bg-[#161618] border-b lg:border-b-0 lg:border-l border-[#26262A] flex flex-col justify-between">
        <div className="p-5 space-y-5">
          <div>
            <p className="text-[11px] font-semibold text-[#71717A] mb-4">جلسة جديدة</p>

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
                  className="w-full h-9 rounded-[5px] bg-[#0D0D0F] border border-[#34343A] px-3 text-[13px] text-[#EDEDEF] placeholder-[#52525B] focus:outline-none focus:border-[#A1A1AA] transition-colors"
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
                  className="w-full h-9 rounded-[5px] bg-[#0D0D0F] border border-[#34343A] px-3 text-[13px] font-mono text-[#EDEDEF] text-right tabular-nums focus:outline-none focus:border-[#A1A1AA] transition-colors"
                />

                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {PRESETS.map((minutes) => (
                    <button
                      key={minutes}
                      type="button"
                      onClick={() => {
                        setDuration(String(minutes));
                        setValidationError('');
                      }}
                      className={`h-7 rounded-[4px] text-xs font-mono border transition-colors cursor-pointer ${
                        Number(duration) === minutes
                          ? 'bg-[#26262A] border-[#52525B] text-[#EDEDEF]'
                          : 'bg-[#0D0D0F] border-[#26262A] text-[#A1A1AA] hover:text-[#EDEDEF] hover:border-[#34343A]'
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
                  className="w-full h-9 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] active:bg-[#D4D4D8] text-[#0B0B0D] text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  بدء الجلسة
                </button>

                <button
                  type="button"
                  onClick={() => handleStart(5)}
                  className="w-full h-8 rounded-[5px] bg-[#1C1C1F] hover:bg-[#252529] border border-[#2C2C32] text-[#A1A1AA] hover:text-[#EDEDEF] text-xs font-medium transition-colors cursor-pointer"
                >
                  معاينة 5 ثوانٍ
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Summary Footer */}
        <div className="border-t border-[#26262A] px-5 py-3.5 grid grid-cols-2 gap-4">
          <div>
            <p className="text-[11px] text-[#71717A]">الجلسات</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#EDEDEF] leading-tight mt-0.5">
              {sessions.length}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#71717A]">إجمالي الدقائق</p>
            <p className="text-lg font-semibold font-mono tabular-nums text-[#EDEDEF] leading-tight mt-0.5">
              {totalMinutes}
            </p>
          </div>
        </div>
      </aside>

      {/* Main Ledger Pane */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#111113]">
        {/* Toolbar */}
        <div className="h-[52px] shrink-0 px-5 border-b border-[#26262A] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-[13px] font-semibold text-[#EDEDEF] whitespace-nowrap">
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
                className="w-36 sm:w-48 h-8 rounded-[5px] bg-[#0D0D0F] border border-[#26262A] pr-8 pl-3 text-xs text-[#EDEDEF] placeholder-[#52525B] focus:outline-none focus:border-[#52525B]"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadJson}
              className="flex items-center gap-1.5 h-8 px-3 rounded-[5px] bg-[#161618] hover:bg-[#1F1F23] border border-[#26262A] text-xs text-[#D4D4D8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
              <p className="text-[13px] font-medium text-[#A1A1AA]">
                {sessions.length === 0 ? 'لا توجد جلسات مسجلة' : 'لا توجد نتائج مطابقة'}
              </p>
              <p className="text-xs text-[#71717A] mt-1.5">
                {sessions.length === 0
                  ? 'ابدأ أول جلسة من اللوحة الجانبية ليتم حفظها هنا تلقائياً.'
                  : 'غيّر كلمة البحث لعرض الجلسات الأخرى.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-right border-collapse">
              <thead className="sticky top-0 bg-[#141416] z-10">
                <tr className="border-b border-[#26262A] text-xs font-medium text-[#71717A]">
                  <th className="py-2.5 px-5 whitespace-nowrap">التاريخ والوقت</th>
                  <th className="py-2.5 px-5 whitespace-nowrap">المادة</th>
                  <th className="py-2.5 px-5 whitespace-nowrap">المدة</th>
                  <th className="py-2.5 px-5 whitespace-nowrap">الحالة</th>
                  <th className="py-2.5 px-4 w-10" aria-label="حذف" />
                </tr>
              </thead>
              <tbody>
                {filteredSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="border-b border-[#1E1E22] hover:bg-[#19191C] transition-colors text-[13px] h-10"
                  >
                    <td
                      dir="ltr"
                      className="px-5 font-mono text-xs text-[#A1A1AA] text-right tabular-nums whitespace-nowrap"
                    >
                      {formatDateTime(session.startedAt)}
                    </td>
                    <td className="px-5 font-medium text-[#EDEDEF]">
                      {session.subject}
                    </td>
                    <td className="px-5 text-xs text-[#D4D4D8] tabular-nums whitespace-nowrap">
                      {session.durationMinutes} دقيقة
                      {session.extendedMinutes > 0 && (
                        <span className="text-[#71717A] mr-1.5">
                          (+{session.extendedMinutes})
                        </span>
                      )}
                    </td>
                    <td className="px-5 text-xs text-[#71717A] whitespace-nowrap">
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
        <footer className="h-8 shrink-0 px-5 bg-[#0E0E10] border-t border-[#26262A] flex items-center justify-between gap-4 text-[11px] text-[#71717A]">
          <span dir="ltr" className="font-mono truncate">
            win-x64 · .NET 8.0 WPF · Chrome Default Profile
          </span>
          <button
            type="button"
            onClick={onOpenCodeExplorer}
            className="text-[#A1A1AA] hover:text-[#EDEDEF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            استعراض الكود المصدري
          </button>
        </footer>
      </section>
    </div>
  );
}
