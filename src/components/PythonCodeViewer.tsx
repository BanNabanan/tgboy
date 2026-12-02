import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';

export interface PythonFileItem {
  name: string;
  content: string;
  role: string;
  language: string;
  lines: number;
}

interface PythonCodeViewerProps {
  files: PythonFileItem[];
  isLoading: boolean;
}

export const PythonCodeViewer: React.FC<PythonCodeViewerProps> = ({ files, isLoading }) => {
  const [selectedName, setSelectedName] = useState<string>('bot.py');
  const [copiedName, setCopiedName] = useState<string | null>(null);

  const activeFile = files.find((f) => f.name === selectedName) || files[0];

  async function handleCopy() {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedName(activeFile.name);
      setTimeout(() => setCopiedName(null), 1800);
    } catch {
      // Clipboard fallback
    }
  }

  function handleDownloadSingle() {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (isLoading) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500 dark:text-slate-400">
        Загрузка исходного кода Python-бота...
      </div>
    );
  }

  if (!activeFile) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500 dark:text-slate-400">
        Файлы проекта не найдены.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <aside className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
        <div className="px-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Файлы Python-проекта</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            aiogram 3 · APScheduler · aiosqlite · aiohttp
          </p>
        </div>

        <div className="space-y-1">
          {files.map((file) => {
            const isSelected = file.name === activeFile.name;
            return (
              <button
                key={file.name}
                type="button"
                onClick={() => setSelectedName(file.name)}
                className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors flex items-start justify-between gap-3 ${
                  isSelected
                    ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-mono font-semibold">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
                    <span className="truncate">{file.name}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{file.role}</p>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                  {file.lines}L
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900">
          <div className="min-w-0">
            <div className="text-sm font-mono font-semibold text-slate-900 dark:text-slate-100 truncate">
              python_bot/{activeFile.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{activeFile.role}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedName === activeFile.name ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Скопировано
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Копировать
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadSingle}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Скачать файл
            </button>
          </div>
        </div>

        <div className="bg-slate-950 text-slate-100 p-4 overflow-x-auto max-h-[620px] overflow-y-auto">
          <pre className="text-xs font-mono leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </section>
    </div>
  );
};
