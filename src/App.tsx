import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Download } from 'lucide-react';
import { CodeExplorerView } from './components/CodeExplorerView';
import { LockScreenOverlay } from './components/LockScreenOverlay';
import { SimulatorView } from './components/SimulatorView';
import { BINARY_ASSET_PATHS, PROJECT_FILES } from './data/projectFiles';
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
  }: {
    durationMinutes: number;
    extendedMinutes: number;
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
      completedNormally: true,
      exitReason: 'مكتملة',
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

      // Include binary Windows .ico and .png icon assets inside the exported ZIP
      await Promise.all(
        BINARY_ASSET_PATHS.map(async (asset) => {
          const response = await fetch(asset.url);
          if (response.ok) {
            const buffer = await response.arrayBuffer();
            zip.file(asset.zipPath, buffer);
          }
        }),
      );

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
    <div className="h-screen bg-[#0F0F11] text-[#F2F2F4] flex flex-col overflow-hidden">
      {/* Compact Native Workbench Top Bar */}
      <header className="h-12 shrink-0 bg-[#121214] border-b border-[#232328] px-4 sm:px-5 flex items-center justify-between gap-8">
        {/* Zone 1: Custom Icon + Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveView('simulator');
          }}
          className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-[#F2F2F4] whitespace-nowrap shrink-0"
          dir="ltr"
        >
          <img
            src="/favicon.png"
            alt="StudyLock"
            className="w-6 h-6 rounded-[6px] shrink-0"
          />
          <span>StudyLock</span>
        </a>

        {/* Zone 2: Minimal Nav Links */}
        <nav className="flex items-center gap-6 text-[13px] font-medium h-full">
          <button
            type="button"
            onClick={() => setActiveView('simulator')}
            className={`h-full border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'simulator'
                ? 'border-[#F2F2F4] text-[#F2F2F4]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F2F2F4]'
            }`}
          >
            المحاكي
          </button>
          <button
            type="button"
            onClick={() => setActiveView('files')}
            className={`h-full border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'files'
                ? 'border-[#F2F2F4] text-[#F2F2F4]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F2F2F4]'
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
          className="flex items-center gap-1.5 h-8 px-3.5 rounded-[5px] bg-[#F4F4F5] hover:bg-[#E4E4E7] disabled:opacity-50 text-[#0A0A0C] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
