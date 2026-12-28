import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { PROJECT_FILES, PUBLISH_COMMAND } from '../data/projectFiles';

export function CodeExplorerView() {
  const [selectedPath, setSelectedPath] = useState<string>(PROJECT_FILES[0].path);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedFile = useMemo(
    () => PROJECT_FILES.find((f) => f.path === selectedPath) ?? PROJECT_FILES[0],
    [selectedPath],
  );

  const groupedFiles = useMemo(() => {
    const groups = new Map<string, typeof PROJECT_FILES>();
    for (const file of PROJECT_FILES) {
      const existing = groups.get(file.group) ?? [];
      existing.push(file);
      groups.set(file.group, existing);
    }
    return Array.from(groups.entries());
  }, []);

  const lines = useMemo(() => selectedFile.content.replace(/\r\n/g, '\n').split('\n'), [selectedFile]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const downloadSingleFile = () => {
    const blob = new Blob([selectedFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = selectedFile.name;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-[#1D2535]">
        <div>
          <h1 className="text-2xl font-bold text-[#F1F5F9]">ملفات مشروع StudyLock الكاملة</h1>
          <p className="text-sm text-[#94A3B8] mt-1.5">
            جميع ملفات C# وXAML وإعداد المشروع وملف GitHub Actions بدون أي اختصار ({PROJECT_FILES.length} ملفاً).
          </p>
        </div>
      </div>

      {/* Publish Command Bar */}
      <div className="rounded-xl bg-[#10151F] border border-[#1D2535] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#94A3B8] mb-1">أمر البناء وإخراج ملف StudyLock.exe المستقل</p>
          <code
            dir="ltr"
            className="block text-xs font-mono text-[#E2E8F0] overflow-x-auto whitespace-nowrap pb-0.5"
          >
            {PUBLISH_COMMAND}
          </code>
        </div>
        <button
          type="button"
          onClick={() => void copyText(PUBLISH_COMMAND, 'cmd')}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#090C11] hover:bg-[#151C29] border border-[#2C3950] text-xs font-medium text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {copiedKey === 'cmd' ? <Check className="w-3.5 h-3.5 text-blue-400" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedKey === 'cmd' ? 'تم النسخ' : 'نسخ الأمر'}
        </button>
      </div>

      {/* 2-Pane IDE Explorer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 rounded-xl bg-[#10151F] border border-[#1D2535] overflow-hidden min-h-[600px]">
        {/* File Tree Sidebar */}
        <aside className="lg:col-span-3 border-b lg:border-b-0 lg:border-l border-[#1D2535] bg-[#0C111A] p-4 overflow-y-auto max-h-[320px] lg:max-h-[760px]">
          <div className="space-y-5">
            {groupedFiles.map(([groupName, files]) => (
              <div key={groupName}>
                <p className="text-xs font-semibold text-[#64748B] px-2.5 mb-2">{groupName}</p>
                <div className="space-y-1">
                  {files.map((file) => {
                    const isActive = file.path === selectedFile.path;
                    return (
                      <button
                        key={file.path}
                        type="button"
                        onClick={() => setSelectedPath(file.path)}
                        className={`w-full text-right px-2.5 py-2 rounded-md text-xs transition-colors flex flex-col items-start cursor-pointer ${
                          isActive
                            ? 'bg-[#172338] text-white'
                            : 'text-[#CBD5E1] hover:bg-[#141B28]'
                        }`}
                      >
                        <span dir="ltr" className="font-mono font-medium truncate w-full text-left">
                          {file.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Source Code Pane */}
        <div className="lg:col-span-9 flex flex-col min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5 border-b border-[#1D2535] bg-[#0E131D]">
            <div className="min-w-0">
              <p dir="ltr" className="text-sm font-mono font-semibold text-[#F1F5F9] truncate text-right">
                {selectedFile.path}
              </p>
              <p className="text-xs text-[#94A3B8] mt-0.5">{selectedFile.description}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void copyText(selectedFile.content, selectedFile.path)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#151C29] hover:bg-[#1C2536] border border-[#2C3950] text-xs font-medium text-[#F1F5F9] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copiedKey === selectedFile.path ? (
                  <Check className="w-3.5 h-3.5 text-blue-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedKey === selectedFile.path ? 'تم النسخ' : 'نسخ الكود'}
              </button>
              <button
                type="button"
                onClick={downloadSingleFile}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#090C11] hover:bg-[#151C29] border border-[#1D2535] text-xs text-[#CBD5E1] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                تحميل الملف
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-[#080B10] max-h-[680px]" dir="ltr">
            <table className="w-full border-collapse font-mono text-xs leading-6">
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index} className="hover:bg-[#10151F]/80">
                    <td className="select-none text-right pr-4 pl-4 text-[#475569] tabular-nums align-top w-12 sticky left-0 bg-[#080B10]">
                      {index + 1}
                    </td>
                    <td className="pr-6 text-[#E2E8F0] whitespace-pre">{line || ' '}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
