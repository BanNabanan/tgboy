import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Lock, LogOut, Moon, ShieldCheck, Sun, User, X } from 'lucide-react';
import { TelegramSimulator } from './components/TelegramSimulator';
import { TetrisGame } from './components/TetrisGame';
import { MiniRegistration } from './components/MiniRegistration';
import { ProfileModal } from './components/ProfileModal';
import { PythonCodeViewer, PythonFileItem } from './components/PythonCodeViewer';
import { CacheStatusItem, SchedulerCacheView } from './components/SchedulerCacheView';
import { SetupGuideView } from './components/SetupGuideView';
import {
  UserProfile,
  ZODIAC_MAP,
  ZodiacKey,
  parseStoredProfiles,
} from './utils/horoscopeLogic';

const PROFILES_STORAGE_KEY = 'santa-profiles-v1';
const ACTIVE_PROFILE_ID_KEY = 'santa-active-profile-id-v1';

function createProfileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

type MainView = 'horoscope' | 'game' | 'admin';
type AdminSubTab = 'code' | 'cache' | 'setup';
type ThemeMode = 'light' | 'dark';

export default function App() {
  const [mainView, setMainView] = useState<MainView>('horoscope');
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
  const [profiles, setProfiles] = useState<UserProfile[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const loaded = parseStoredProfiles(localStorage.getItem(PROFILES_STORAGE_KEY));
      if (loaded.length > 0) return loaded;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return [
          {
            id: 'guest-autostart',
            name: 'Гость',
            zodiacKey: 'leo',
            themeColor: 'blue',
            weatherCityKey: 'volgograd',
            autoSendEnabled: true,
            notifyTime: '08:00',
            lastSentMskDate: null,
            updatedAt: new Date().toISOString(),
          },
        ];
      }
    } catch {
      // Ignore storage restrictions
    }
    return [];
  });

  const [activeProfileId, setActiveProfileId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const savedId = localStorage.getItem(ACTIVE_PROFILE_ID_KEY);
      if (savedId) return savedId;
      const loaded = parseStoredProfiles(localStorage.getItem(PROFILES_STORAGE_KEY));
      if (loaded.length > 0) return loaded[0].id;
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'guest-autostart';
    } catch {
      // Ignore storage restrictions
    }
    return null;
  });

  const [isRegisteringNew, setIsRegisteringNew] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved');
  const [sendNowTick, setSendNowTick] = useState(0);
  const syncTimerRef = useRef<number | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const gameSlideRef = useRef<HTMLDivElement | null>(null);
  const ignoreScrollSyncUntilRef = useRef<number>(0);

  const [pythonFiles, setPythonFiles] = useState<PythonFileItem[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [cacheItems, setCacheItems] = useState<CacheStatusItem[]>([]);

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) || (profiles.length > 0 && !isRegisteringNew ? profiles[0] : null);

  const activeAccent = activeProfile?.themeColor || 'blue';

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('astrobot-theme', theme);
    } catch {
      // Ignore storage restrictions
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', activeAccent);
  }, [activeAccent]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(profiles));
      if (activeProfileId) {
        localStorage.setItem(ACTIVE_PROFILE_ID_KEY, activeProfileId);
      }
    } catch {
      // Ignore storage restrictions
    }
  }, [profiles, activeProfileId]);

  const syncProfileToServer = useCallback(async (profileToSync: UserProfile) => {
    setSaveStatus('saving');
    try {
      await fetch(`/api/profiles/${encodeURIComponent(profileToSync.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileToSync),
      });
    } catch {
      // Offline / transient error still saved locally
    } finally {
      setSaveStatus('saved');
    }
  }, []);

  // Ensure initial profile is synced to backend on startup
  useEffect(() => {
    if (activeProfile) {
      void syncProfileToServer(activeProfile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfile?.id]);

  function handleCompleteRegistration(data: {
    name: string;
    zodiacKey: ZodiacKey;
    autoSendEnabled: boolean;
    notifyTime: string;
  }) {
    const newProfile: UserProfile = {
      id: createProfileId(),
      name: data.name,
      zodiacKey: data.zodiacKey,
      themeColor: 'blue',
      weatherCityKey: 'volgograd',
      autoSendEnabled: data.autoSendEnabled,
      notifyTime: data.notifyTime,
      lastSentMskDate: null,
      updatedAt: new Date().toISOString(),
    };
    setProfiles((prev) => [...prev, newProfile]);
    setActiveProfileId(newProfile.id);
    setIsRegisteringNew(false);
    setMainView('horoscope');
    void syncProfileToServer(newProfile);
  }

  const handleUpdateActiveProfile = useCallback(
    (patch: Partial<UserProfile>) => {
      if (!activeProfile) return;
      const updated: UserProfile = {
        ...activeProfile,
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setProfiles((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setSaveStatus('saving');
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        void syncProfileToServer(updated);
      }, 300);
    },
    [activeProfile, syncProfileToServer]
  );

  function handleSwitchProfile(profileId: string) {
    setActiveProfileId(profileId);
    setIsRegisteringNew(false);
    const target = profiles.find((p) => p.id === profileId);
    if (target) {
      void syncProfileToServer(target);
    }
  }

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
    setMainView('horoscope');
  }

  const prevMainViewRef = useRef<MainView>(mainView);
  useEffect(() => {
    const prev = prevMainViewRef.current;
    prevMainViewRef.current = mainView;
    if (prev === 'admin' && mainView !== 'admin' && typeof window !== 'undefined' && window.innerWidth < 1024) {
      const el = carouselRef.current;
      if (el) {
        ignoreScrollSyncUntilRef.current = performance.now() + 300;
        const targetLeft =
          mainView === 'game' ? gameSlideRef.current?.offsetLeft ?? el.clientWidth : 0;
        el.scrollTo({ left: targetLeft, behavior: 'auto' });
      }
    }
  }, [mainView]);

  const navigateMainView = useCallback((target: 'horoscope' | 'game') => {
    setMainView(target);
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    const el = carouselRef.current;
    if (el && typeof window !== 'undefined' && window.innerWidth < 1024) {
      ignoreScrollSyncUntilRef.current = performance.now() + 550;
      const targetLeft =
        target === 'game' ? gameSlideRef.current?.offsetLeft ?? el.clientWidth : 0;
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  }, []);

  const handleCarouselScroll = useCallback(() => {
    const el = carouselRef.current;
    if (!el || typeof window === 'undefined' || window.innerWidth >= 1024) return;
    if (performance.now() < ignoreScrollSyncUntilRef.current) return;
    const gameLeft = gameSlideRef.current?.offsetLeft ?? el.clientWidth;
    if (gameLeft <= 0) return;
    const nextView: MainView = el.scrollLeft >= gameLeft * 0.5 ? 'game' : 'horoscope';
    setMainView((prev) => (prev === 'admin' || prev === nextView ? prev : nextView));
  }, []);

  const adminTabs: Array<{ id: AdminSubTab; label: string }> = [
    { id: 'code', label: 'Код на Python' },
    { id: 'cache', label: 'Кэш и рассылка' },
    { id: 'setup', label: 'Установка' },
  ];

  return (
    <div className="min-h-screen accent-page-bg text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 transition-colors">
        <div className="max-w-7xl mx-auto px-2 sm:px-4 md:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="min-w-0 flex-1 flex items-center gap-2 sm:gap-6">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                navigateMainView('horoscope');
              }}
              className="text-sm sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
            >
              Санта
            </a>

            <nav
              aria-label="Разделы приложения"
              className="min-w-0 flex items-center gap-2 sm:gap-5 overflow-x-auto no-scrollbar"
            >
              <button
                type="button"
                onClick={() => navigateMainView('horoscope')}
                className={`py-1.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  mainView === 'horoscope'
                    ? 'accent-tab-active text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Гороскоп
              </button>
              <button
                type="button"
                onClick={() => navigateMainView('game')}
                className={`py-1.5 text-xs sm:text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  mainView === 'game'
                    ? 'accent-tab-active text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Мини игра
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeProfile) {
                  setShowProfileModal(true);
                } else {
                  navigateMainView('horoscope');
                }
              }}
              aria-label="Профиль"
              title={activeProfile ? `Профиль: ${activeProfile.name}` : 'Регистрация профиля'}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 h-8 sm:h-9 rounded-lg border text-xs font-medium transition-colors shrink-0 ${
                activeProfile
                  ? 'accent-soft hover:opacity-90'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              {activeProfile ? (
                <>
                  <span className="text-sm leading-none">
                    {ZODIAC_MAP[activeProfile.zodiacKey].symbol}
                  </span>
                  <span className="hidden sm:inline max-w-[110px] truncate">
                    {activeProfile.name}
                  </span>
                  <User className="w-3.5 h-3.5 hidden min-[370px]:inline sm:hidden" />
                </>
              ) : (
                <>
                  <User className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Профиль</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={
                theme === 'dark'
                  ? 'Переключить на светлую тему'
                  : 'Переключить на тёмную тему'
              }
              title={theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0"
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
              aria-label="Админ"
              title="Админ-панель"
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3.5 h-8 sm:h-9 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                mainView === 'admin'
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-900 dark:border-slate-700 hover:bg-slate-800 dark:hover:bg-slate-700'
              }`}
            >
              {isAdminUnlocked ? (
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden min-[380px]:inline">Админ</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-2 sm:px-4 md:px-6 py-3 sm:py-6 min-w-0">
        {mainView !== 'admin' && (
          <div
            ref={carouselRef}
            onScroll={handleCarouselScroll}
            data-testid="swipe-carousel"
            className="flex items-start overflow-x-auto snap-x snap-mandatory no-scrollbar gap-4 lg:block lg:gap-0"
          >
            <div
              data-testid="swipe-slide-horoscope"
              className={`w-full shrink-0 snap-start lg:w-auto ${
                mainView === 'horoscope' ? 'lg:block' : 'lg:hidden'
              }`}
            >
              {!activeProfile || isRegisteringNew ? (
                <MiniRegistration onComplete={handleCompleteRegistration} />
              ) : (
                <TelegramSimulator
                  profile={activeProfile}
                  sendNowTick={sendNowTick}
                  onUpdateProfile={handleUpdateActiveProfile}
                  onOpenProfile={() => setShowProfileModal(true)}
                  onCacheUpdated={loadCacheStatus}
                />
              )}
            </div>

            <div
              ref={gameSlideRef}
              data-testid="swipe-slide-game"
              className={`w-full shrink-0 snap-start lg:w-auto ${
                mainView === 'game' ? 'lg:block' : 'lg:hidden'
              }`}
            >
              <TetrisGame isActive={mainView === 'game'} />
            </div>
          </div>
        )}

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

      {showProfileModal && activeProfile && (
        <ProfileModal
          profile={activeProfile}
          allProfiles={profiles}
          saveStatus={saveStatus}
          onUpdateProfile={handleUpdateActiveProfile}
          onSwitchProfile={handleSwitchProfile}
          onStartNewRegistration={() => {
            setIsRegisteringNew(true);
            setMainView('horoscope');
          }}
          onSendNow={() => {
            setMainView('horoscope');
            setSendNowTick((t) => t + 1);
          }}
          onClose={() => setShowProfileModal(false)}
        />
      )}
    </div>
  );
}
