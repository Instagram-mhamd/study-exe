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
  const [subject, setSubject] = useState<string>('الرياضيات — التفاضل والتكامل');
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
      setValidationError('يرجى إدخال اسم المادة قبل بدء الجلسة.');
      return;
    }

    const parsed = Number.parseInt(duration.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 720) {
      setValidationError('يرجى إدخال مدة صحيحة بين 1 و 720 دقيقة.');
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
    <div className="space-y-8">
      {/* Page heading & quiet summary strip */}
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 pb-6 border-b border-[#1D2535]">
        <div className="max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F1F5F9]">
            معاينة تطبيق StudyLock للويندوز
          </h1>
          <p className="text-sm sm:text-base text-[#94A3B8] mt-2 leading-relaxed">
            نسخة تفاعلية تحاكي تطبيق سطح المكتب الأصلي المبني بلغة C# WPF على .NET 8.0. جميع ملفات
            المشروع الحقيقية وملف GitHub Actions جاهزة للاستعراض أو التحميل بصيغة ZIP.
          </p>
        </div>

        <div className="flex items-center gap-8 shrink-0">
          <div>
            <p className="text-xs text-[#94A3B8]">إجمالي الجلسات</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#F1F5F9] mt-0.5">
              {sessions.length}
            </p>
          </div>
          <div className="h-9 w-px bg-[#1D2535]" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#94A3B8]">إجمالي الدقائق</p>
            <p className="text-2xl font-semibold font-mono tabular-nums text-[#F1F5F9] mt-0.5">
              {totalMinutes}
            </p>
          </div>
        </div>
      </div>

      {/* Main 2-column desktop split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Session Setup Form */}
        <section className="lg:col-span-4 rounded-xl bg-[#10151F] border border-[#1D2535] p-6 flex flex-col">
          <h2 className="text-lg font-semibold text-[#F1F5F9] mb-5">جلسة دراسة جديدة</h2>

          <div className="space-y-5 flex-1">
            <div>
              <label htmlFor="subject-input" className="block text-sm text-[#94A3B8] mb-2">
                اسم المادة
              </label>
              <input
                id="subject-input"
                type="text"
                maxLength={80}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="مثال: الفيزياء، البرمجة، اللغة الإنجليزية"
                className="w-full rounded-lg bg-[#090C11] border border-[#2C3950] px-4 py-2.5 text-sm text-[#F1F5F9] placeholder-[#475569] focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>

            <div>
              <label htmlFor="duration-input" className="block text-sm text-[#94A3B8] mb-2">
                مدة الجلسة بالدقائق
              </label>
              <input
                id="duration-input"
                type="number"
                min={1}
                max={720}
                dir="ltr"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="w-full rounded-lg bg-[#090C11] border border-[#2C3950] px-4 py-2.5 text-base font-mono text-[#F1F5F9] text-right tabular-nums focus:outline-none focus:border-blue-500 transition-colors"
              />

              <div className="grid grid-cols-4 gap-2 mt-3">
                {PRESETS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => {
                      setDuration(String(minutes));
                      setValidationError('');
                    }}
                    className={`py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      Number(duration) === minutes
                        ? 'bg-[#172338] border-blue-500/70 text-[#F1F5F9]'
                        : 'bg-[#090C11] border-[#1D2535] text-[#94A3B8] hover:text-[#F1F5F9] hover:border-[#2C3950]'
                    }`}
                  >
                    {minutes} د
                  </button>
                ))}
              </div>
            </div>

            {validationError && (
              <p className="text-xs text-red-300">{validationError}</p>
            )}
          </div>

          <div className="pt-6 mt-6 border-t border-[#1D2535] space-y-2.5">
            <button
              type="button"
              onClick={() => handleStart()}
              className="w-full py-3 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              بدء الدراسة
            </button>

            <button
              type="button"
              onClick={() => handleStart(5)}
              className="w-full py-2 px-4 rounded-lg bg-[#090C11] hover:bg-[#151C29] border border-[#1D2535] text-[#94A3B8] hover:text-[#F1F5F9] text-xs font-medium transition-colors cursor-pointer"
            >
              تجربة سريعة (5 ثوانٍ لاختبار شاشة النهاية)
            </button>
          </div>
        </section>

        {/* Session History Table */}
        <section className="lg:col-span-8 rounded-xl bg-[#10151F] border border-[#1D2535] flex flex-col overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-[#1D2535]">
            <div className="flex items-center gap-3 min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9] whitespace-nowrap">
                سجل الجلسات السابقة
              </h2>
              <span className="text-xs text-[#64748B]" aria-hidden="true">·</span>
              <span className="text-xs font-mono text-[#64748B] truncate">
                study_sessions.json
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث بالمادة..."
                  className="w-40 sm:w-48 rounded-md bg-[#090C11] border border-[#1D2535] pr-8 pl-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="button"
                onClick={handleDownloadJson}
                title="تصدير study_sessions.json"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#090C11] hover:bg-[#151C29] border border-[#1D2535] text-xs text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                تصدير JSON
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-x-auto">
            {filteredSessions.length === 0 ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center p-8 text-center">
                <p className="text-sm font-medium text-[#CBD5E1]">
                  {sessions.length === 0 ? 'لا توجد جلسات مسجلة بعد' : 'لا توجد نتائج مطابقة للبحث'}
                </p>
                <p className="text-xs text-[#64748B] mt-1.5">
                  {sessions.length === 0
                    ? 'أدخل اسم المادة والمدة ثم اضغط «بدء الدراسة» لتسجيل أول جلسة.'
                    : 'جرّب كلمة بحث أخرى أو امسح حقل البحث.'}
                </p>
              </div>
            ) : (
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-[#1D2535] bg-[#0C111A] text-xs font-semibold text-[#94A3B8]">
                    <th className="py-3 px-5 whitespace-nowrap">التاريخ والوقت</th>
                    <th className="py-3 px-5 whitespace-nowrap">اسم المادة</th>
                    <th className="py-3 px-5 whitespace-nowrap">المدة الإجمالية</th>
                    <th className="py-3 px-5 whitespace-nowrap">الحالة</th>
                    <th className="py-3 px-4 w-12" aria-label="حذف" />
                  </tr>
                </thead>
                <tbody>
                  {filteredSessions.map((session) => (
                    <tr
                      key={session.id}
                      className="border-b border-[#1D2535]/70 last:border-b-0 hover:bg-[#141B28] transition-colors text-sm"
                    >
                      <td
                        dir="ltr"
                        className="py-3 px-5 font-mono text-xs text-[#CBD5E1] text-right tabular-nums whitespace-nowrap"
                      >
                        {formatDateTime(session.startedAt)}
                      </td>
                      <td className="py-3 px-5 font-medium text-[#F1F5F9]">
                        {session.subject}
                      </td>
                      <td className="py-3 px-5 text-[#E2E8F0] tabular-nums whitespace-nowrap">
                        {session.durationMinutes} دقيقة
                        {session.extendedMinutes > 0 && (
                          <span className="text-xs text-[#94A3B8] mr-1.5">
                            (+{session.extendedMinutes} تمديد)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-xs text-[#94A3B8] whitespace-nowrap">
                        {session.exitReason}
                      </td>
                      <td className="py-3 px-4 text-left">
                        <button
                          type="button"
                          onClick={() => onDeleteSession(session.id)}
                          aria-label={`حذف جلسة ${session.subject}`}
                          className="p-1.5 rounded text-[#64748B] hover:text-red-300 hover:bg-red-950/30 transition-colors cursor-pointer"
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
        </section>
      </div>

      {/* Concise Native Windows Feature Matrix */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
        <div className="border-t border-[#1D2535] pt-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">01. حماية Win32 أصلية</h3>
          <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
            خطاف <span className="font-mono text-[#CBD5E1]">SetWindowsHookEx</span> يعطّل Win وAlt+Tab وAlt+Esc وCtrl+Esc، مع إخفاء <span className="font-mono text-[#CBD5E1]">Shell_TrayWnd</span> وإغلاق <span className="font-mono text-[#CBD5E1]">Taskmgr</span> تلقائياً.
          </p>
        </div>

        <div className="border-t border-[#1D2535] pt-4">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">02. ملف تشغيل مستقل واحد</h3>
          <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
            ملف <span className="font-mono text-[#CBD5E1]">build.yml</span> يبني المشروع على <span className="font-mono text-[#CBD5E1]">windows-latest</span> ويخرج ملف <span className="font-mono text-[#CBD5E1]">StudyLock.exe</span> مستقلاً يعمل بدون تثبيت .NET.
          </p>
        </div>

        <div className="border-t border-[#1D2535] pt-4 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[#F1F5F9]">03. فك قفل طارئ بالرياضيات</h3>
            <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
              توليد مسائل مثل <span dir="ltr" className="font-mono text-[#CBD5E1]">(47 × 18) + 365</span> وتغيير المسألة فوراً عند إدخال أي إجابة خاطئة.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCodeExplorer}
            className="text-xs text-blue-400 hover:text-blue-300 font-medium self-start mt-3 transition-colors cursor-pointer"
          >
            استعرض جميع ملفات الكود ←
          </button>
        </div>
      </section>
    </div>
  );
}
