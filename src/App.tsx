import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { CodeExplorerView } from './components/CodeExplorerView';
import { LockScreenOverlay } from './components/LockScreenOverlay';
import { SimulatorView } from './components/SimulatorView';
import { PROJECT_FILES } from './data/projectFiles';
import type { StudySession } from './types';

const STORAGE_KEY = 'studylock_sessions_v1';

type ActiveView = 'simulator' | 'files';

interface ActiveLock {
  subject: string;
  initialMinutes: number;
  initialSeconds: number;
}

function loadInitialSessions(): StudySession[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('simulator');
  const [sessions, setSessions] = useState<StudySession[]>(loadInitialSessions);
  const [activeLock, setActiveLock] = useState<ActiveLock | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      // Ignore quota errors
    }
  }, [sessions]);

  const handleStartSession = (subject: string, durationMinutes: number, overrideSeconds?: number) => {
    setActiveLock({
      subject,
      initialMinutes: durationMinutes,
      initialSeconds: overrideSeconds ?? durationMinutes * 60,
    });
  };

  const handleFinishSession = ({
    durationMinutes,
    extendedMinutes,
    completedNormally,
    exitReason,
  }: {
    durationMinutes: number;
    extendedMinutes: number;
    completedNormally: boolean;
    exitReason: 'مكتملة' | 'فك قفل طارئ';
  }) => {
    if (!activeLock) return;

    const now = new Date();
    const newSession: StudySession = {
      id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : String(Date.now()),
      subject: activeLock.subject,
      startedAt: now.toISOString(),
      endedAt: now.toISOString(),
      initialMinutes: activeLock.initialMinutes,
      extendedMinutes,
      durationMinutes,
      completedNormally,
      exitReason,
    };

    setSessions((prev) => [newSession, ...prev]);
    setActiveLock(null);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((session) => session.id !== id));
  };

  const handleDownloadProjectZip = async () => {
    setIsExporting(true);
    try {
      const zip = new JSZip();
      for (const file of PROJECT_FILES) {
        zip.file(file.path, file.content);
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'StudyLock-WPF-NET8.zip';
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#090C11] text-[#F1F5F9] flex flex-col">
      {/* Clean 3-zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-[#090C11]/95 backdrop-blur-sm border-b border-[#1D2535]">
        <div className="max-w-[1240px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('simulator');
            }}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            StudyLock
          </a>

          {/* Zone 2: Navigation Links */}
          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('simulator')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'simulator'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-[#94A3B8] hover:text-white'
              }`}
            >
              معاينة التطبيق
            </button>
            <button
              type="button"
              onClick={() => setActiveView('files')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'files'
                  ? 'border-blue-500 text-white'
                  : 'border-transparent text-[#94A3B8] hover:text-white'
              }`}
            >
              ملفات المشروع
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            onClick={() => void handleDownloadProjectZip()}
            disabled={isExporting}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{isExporting ? 'جارٍ التجهيز...' : 'تحميل المشروع ZIP'}</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-[1240px] w-full mx-auto px-6 py-8">
        {activeView === 'simulator' ? (
          <SimulatorView
            sessions={sessions}
            onStartSession={handleStartSession}
            onDeleteSession={handleDeleteSession}
            onOpenCodeExplorer={() => setActiveView('files')}
          />
        ) : (
          <CodeExplorerView />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#1D2535] py-5">
        <div className="max-w-[1240px] mx-auto px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
          <span>StudyLock · C# WPF (.NET 8.0) · Win32 Kiosk Lock</span>
          <span dir="ltr" className="font-mono">win-x64 · PublishSingleFile</span>
        </div>
      </footer>

      {/* Active Fullscreen Lock Simulation */}
      {activeLock && (
        <LockScreenOverlay
          subject={activeLock.subject}
          initialMinutes={activeLock.initialMinutes}
          initialSeconds={activeLock.initialSeconds}
          onFinishSession={handleFinishSession}
        />
      )}
    </div>
  );
}
