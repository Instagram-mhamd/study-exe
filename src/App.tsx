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
    <div className="h-screen bg-[#111113] text-[#EDEDEF] flex flex-col overflow-hidden">
      {/* Compact Native Workbench Top Bar */}
      <header className="h-12 shrink-0 bg-[#141416] border-b border-[#26262A] px-4 sm:px-5 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveView('simulator');
          }}
          className="text-sm font-semibold tracking-tight text-[#EDEDEF] whitespace-nowrap shrink-0"
          dir="ltr"
        >
          StudyLock
        </a>

        {/* Zone 2: Minimal Nav Links */}
        <nav className="flex items-center gap-6 text-[13px] font-medium h-full">
          <button
            type="button"
            onClick={() => setActiveView('simulator')}
            className={`h-full border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'simulator'
                ? 'border-[#EDEDEF] text-[#EDEDEF]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#EDEDEF]'
            }`}
          >
            المحاكي
          </button>
          <button
            type="button"
            onClick={() => setActiveView('files')}
            className={`h-full border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'files'
                ? 'border-[#EDEDEF] text-[#EDEDEF]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#EDEDEF]'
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
          className="flex items-center gap-1.5 h-8 px-3.5 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] disabled:opacity-50 text-[#0B0B0D] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isExporting ? 'جارٍ التجهيز...' : 'تحميل ZIP'}</span>
        </button>
      </header>

      {/* Edge-to-Edge Workbench Canvas */}
      <main id="top" className="flex-1 min-h-0 flex flex-col overflow-hidden">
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

      {/* Active Floating Top Bar Lock Overlay */}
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
