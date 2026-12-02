import { useCallback, useEffect, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { TelegramSimulator } from './components/TelegramSimulator';
import { PythonCodeViewer, PythonFileItem } from './components/PythonCodeViewer';
import { CacheStatusItem, SchedulerCacheView } from './components/SchedulerCacheView';
import { SetupGuideView } from './components/SetupGuideView';

type ActiveTab = 'simulator' | 'code' | 'cache' | 'setup';
type ThemeMode = 'light' | 'dark';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('simulator');
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        if (localStorage.getItem('astrobot-theme') === 'dark') return 'dark';
      } catch {
        // Ignore storage restrictions
      }
      if (document.documentElement.classList.contains('dark')) return 'dark';
    }
    return 'light';
  });
  const [pythonFiles, setPythonFiles] = useState<PythonFileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(true);
  const [cacheItems, setCacheItems] = useState<CacheStatusItem[]>([]);

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('astrobot-theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  const loadCacheStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/cache/status');
      if (res.ok) {
        const data = (await res.json()) as { items: CacheStatusItem[] };
        setCacheItems(data.items || []);
      }
    } catch {
      // Ignore transient refresh failure
    }
  }, []);

  useEffect(() => {
    async function loadPythonFiles() {
      setFilesLoading(true);
      try {
        const res = await fetch('/api/python-files');
        if (res.ok) {
          const data = (await res.json()) as { files: PythonFileItem[] };
          setPythonFiles(data.files || []);
        }
      } finally {
        setFilesLoading(false);
      }
    }
    void loadPythonFiles();
    void loadCacheStatus();
  }, [loadCacheStatus]);

  async function handleClearCache() {
    await fetch('/api/cache/clear', { method: 'POST' });
    await loadCacheStatus();
  }

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'simulator', label: 'Симулятор бота' },
    { id: 'code', label: 'Код на Python' },
    { id: 'cache', label: 'Кэш и рассылка' },
    { id: 'setup', label: 'Установка' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 md:sticky md:top-0 z-20 transition-colors">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-3 md:py-0 md:h-16 flex flex-wrap md:flex-nowrap items-center justify-between gap-4 md:gap-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('simulator');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            AstroBot Studio
          </a>

          <nav
            aria-label="Разделы приложения"
            className="order-3 md:order-2 w-full md:w-auto flex items-center gap-5 overflow-x-auto border-t border-slate-100 dark:border-slate-800 md:border-t-0 pt-2 md:pt-0"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-600 dark:border-blue-400 text-slate-900 dark:text-slate-100'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="order-2 md:order-3 flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={
                theme === 'dark'
                  ? 'Переключить на светлую тему'
                  : 'Переключить на тёмную тему'
              }
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            <a
              href="/api/download-zip"
              className="inline-flex items-center gap-2 px-3.5 md:px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Скачать проект (.zip)
            </a>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-8">
        {activeTab === 'simulator' && <TelegramSimulator onCacheUpdated={loadCacheStatus} />}
        {activeTab === 'code' && <PythonCodeViewer files={pythonFiles} isLoading={filesLoading} />}
        {activeTab === 'cache' && (
          <SchedulerCacheView
            items={cacheItems}
            onRefresh={loadCacheStatus}
            onClearCache={handleClearCache}
          />
        )}
        {activeTab === 'setup' && <SetupGuideView />}
      </main>
    </div>
  );
}
