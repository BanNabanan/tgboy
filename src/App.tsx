import React, { useCallback, useEffect, useState } from 'react';
import { Download, Lock, LogOut, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { TelegramSimulator } from './components/TelegramSimulator';
import { PythonCodeViewer, PythonFileItem } from './components/PythonCodeViewer';
import { CacheStatusItem, SchedulerCacheView } from './components/SchedulerCacheView';
import { SetupGuideView } from './components/SetupGuideView';

type MainView = 'simulator' | 'admin';
type AdminSubTab = 'code' | 'cache' | 'setup';
type ThemeMode = 'light' | 'dark';

export default function App() {
  const [mainView, setMainView] = useState<MainView>('simulator');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('code');
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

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
  const [filesLoading, setFilesLoading] = useState(false);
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

  const loadPythonFiles = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    if (isAdminUnlocked) {
      void loadPythonFiles();
      void loadCacheStatus();
    }
  }, [isAdminUnlocked, loadPythonFiles, loadCacheStatus]);

  async function handleClearCache() {
    await fetch('/api/cache/clear', { method: 'POST' });
    await loadCacheStatus();
  }

  function handleAdminButtonClick() {
    if (isAdminUnlocked) {
      setMainView('admin');
      return;
    }
    setPasswordInput('');
    setAuthError(null);
    setShowAuthModal(true);
  }

  async function handleAdminLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!passwordInput.trim() || isVerifying) return;
    setIsVerifying(true);
    setAuthError(null);
    try {
      const res = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: passwordInput.trim() }),
      });
      if (res.ok) {
        setIsAdminUnlocked(true);
        setShowAuthModal(false);
        setPasswordInput('');
        setMainView('admin');
      } else {
        setAuthError('Неверный пароль. Попробуйте снова.');
      }
    } catch {
      setAuthError('Не удалось проверить пароль.');
    } finally {
      setIsVerifying(false);
    }
  }

  function handleLockAdmin() {
    setIsAdminUnlocked(false);
    setMainView('simulator');
  }

  const adminTabs: Array<{ id: AdminSubTab; label: string }> = [
    { id: 'code', label: 'Код на Python' },
    { id: 'cache', label: 'Кэш и рассылка' },
    { id: 'setup', label: 'Установка' },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col transition-colors">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 md:sticky md:top-0 z-20 transition-colors">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 min-w-0">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setMainView('simulator');
              }}
              className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              AstroBot Studio
            </a>

            <nav aria-label="Разделы приложения" className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setMainView('simulator')}
                className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  mainView === 'simulator'
                    ? 'border-blue-600 dark:border-blue-400 text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Гороскоп
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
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

            <button
              type="button"
              onClick={handleAdminButtonClick}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                mainView === 'admin'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-900 dark:border-slate-700 hover:bg-slate-800 dark:hover:bg-slate-700'
              }`}
            >
              {isAdminUnlocked ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <Lock className="w-3.5 h-3.5" />
              )}
              Админ
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 md:px-6 py-8">
        {mainView === 'simulator' && <TelegramSimulator onCacheUpdated={loadCacheStatus} />}

        {mainView === 'admin' && isAdminUnlocked && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 md:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-5 overflow-x-auto">
                {adminTabs.map((tab) => {
                  const active = adminSubTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setAdminSubTab(tab.id)}
                      className={`py-1.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'border-blue-600 dark:border-blue-400 text-slate-900 dark:text-slate-100'
                          : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <a
                  href="/api/download-zip"
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Скачать проект (.zip)
                </a>
                <button
                  type="button"
                  onClick={handleLockAdmin}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Выйти
                </button>
              </div>
            </div>

            {adminSubTab === 'code' && (
              <PythonCodeViewer files={pythonFiles} isLoading={filesLoading} />
            )}
            {adminSubTab === 'cache' && (
              <SchedulerCacheView
                items={cacheItems}
                onRefresh={loadCacheStatus}
                onClearCache={handleClearCache}
              />
            )}
            {adminSubTab === 'setup' && <SetupGuideView />}
          </div>
        )}
      </main>

      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-modal-title"
        >
          <div className="w-full max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h2
                    id="admin-modal-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100"
                  >
                    Вход в админ-панель
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Введите пароль для доступа к коду, кэшу и скачиванию
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                aria-label="Закрыть окно входа"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdminLoginSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="admin-password-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Пароль администратора
                </label>
                <input
                  id="admin-password-input"
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (authError) setAuthError(null);
                  }}
                  placeholder="Введите пароль"
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 dark:focus:border-blue-400"
                />
              </div>

              {authError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{authError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAuthModal(false)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={!passwordInput.trim() || isVerifying}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  {isVerifying ? 'Проверка...' : 'Войти'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
