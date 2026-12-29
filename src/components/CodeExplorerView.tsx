import { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { PROJECT_FILES, PUBLISH_COMMAND } from '../data/projectFiles';

function getFileExtensionTag(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? parts[parts.length - 1].toUpperCase() : 'TXT';
}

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

  const lines = useMemo(
    () => selectedFile.content.replace(/\r\n/g, '\n').split('\n'),
    [selectedFile],
  );

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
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
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* IDE File Explorer Sidebar */}
      <aside className="w-full lg:w-[260px] shrink-0 bg-[#161618] border-b lg:border-b-0 lg:border-l border-[#26262A] overflow-y-auto max-h-[220px] lg:max-h-none p-3">
        <div className="space-y-4">
          {groupedFiles.map(([groupName, files]) => (
            <div key={groupName}>
              <p className="text-[11px] font-medium text-[#71717A] px-2 mb-1.5">{groupName}</p>
              <div className="space-y-0.5">
                {files.map((file) => {
                  const isActive = file.path === selectedFile.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full px-2 py-1.5 rounded-[4px] text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-[#26262A] text-[#EDEDEF]'
                          : 'text-[#A1A1AA] hover:bg-[#1F1F23] hover:text-[#EDEDEF]'
                      }`}
                    >
                      <span dir="ltr" className="font-mono truncate">
                        {file.name}
                      </span>
                      <span
                        dir="ltr"
                        className="text-[10px] font-mono text-[#71717A] shrink-0"
                      >
                        {getFileExtensionTag(file.name)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Main Code Editor Buffer */}
      <section className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#0D0D0F]">
        {/* File Tab Header */}
        <div className="h-[52px] shrink-0 px-4 border-b border-[#26262A] bg-[#141416] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p dir="ltr" className="text-xs font-mono font-semibold text-[#EDEDEF] truncate text-right">
              {selectedFile.path}
            </p>
            <p className="text-[11px] text-[#71717A] truncate mt-0.5">
              {selectedFile.description}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void copyText(selectedFile.content, selectedFile.path)}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] bg-[#1C1C1F] hover:bg-[#26262A] border border-[#2C2C32] text-[11px] font-medium text-[#EDEDEF] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedKey === selectedFile.path ? (
                <Check className="w-3 h-3 text-[#EDEDEF]" />
              ) : (
                <Copy className="w-3 h-3 text-[#A1A1AA]" />
              )}
              <span>{copiedKey === selectedFile.path ? 'تم النسخ' : 'نسخ'}</span>
            </button>

            <button
              type="button"
              onClick={downloadSingleFile}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-[4px] bg-[#161618] hover:bg-[#1F1F23] border border-[#26262A] text-[11px] text-[#A1A1AA] hover:text-[#EDEDEF] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3 h-3" />
              <span>تحميل</span>
            </button>
          </div>
        </div>

        {/* Code Lines */}
        <div className="flex-1 min-h-0 overflow-auto" dir="ltr">
          <table className="w-full border-collapse font-mono text-xs leading-[1.65]">
            <tbody>
              {lines.map((line, index) => (
                <tr key={index} className="hover:bg-[#161618]">
                  <td className="select-none text-right pr-4 pl-4 text-[#52525B] tabular-nums align-top w-12 sticky left-0 bg-[#0D0D0F]">
                    {index + 1}
                  </td>
                  <td className="pr-6 text-[#D4D4D8] whitespace-pre">{line || ' '}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Bottom Publish Command Strip */}
        <div className="h-9 shrink-0 px-4 bg-[#141416] border-t border-[#26262A] flex items-center justify-between gap-3">
          <code
            dir="ltr"
            className="text-[11px] font-mono text-[#A1A1AA] overflow-x-auto whitespace-nowrap"
          >
            {PUBLISH_COMMAND}
          </code>
          <button
            type="button"
            onClick={() => void copyText(PUBLISH_COMMAND, 'cmd')}
            className="flex items-center gap-1 text-[11px] text-[#A1A1AA] hover:text-[#EDEDEF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedKey === 'cmd' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copiedKey === 'cmd' ? 'تم النسخ' : 'نسخ أمر البناء'}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
