import React from 'react';
import {
  BellOff,
  CheckCircle2,
  Clock,
  MapPin,
  Palette,
  Send,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import {
  THEME_ACCENTS,
  UserProfile,
  VOLGOGRAD_CITIES,
  VolgogradCityKey,
  ZODIAC_LIST,
  ZODIAC_MAP,
  ZodiacKey,
  formatRuDate,
  getMoscowDateKey,
  getMoscowTimeHHMM,
  normalizeVolgogradCity,
} from '../utils/horoscopeLogic';

interface ProfileModalProps {
  profile: UserProfile;
  allProfiles: UserProfile[];
  saveStatus: 'saved' | 'saving';
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onSwitchProfile: (profileId: string) => void;
  onStartNewRegistration: () => void;
  onSendNow: () => void;
  onClose: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  profile,
  allProfiles,
  saveStatus,
  onUpdateProfile,
  onSwitchProfile,
  onStartNewRegistration,
  onSendNow,
  onClose,
}) => {
  const mskDate = getMoscowDateKey();
  const mskTime = getMoscowTimeHHMM();
  const sign = ZODIAC_MAP[profile.zodiacKey];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="profile-modal-title"
                className="text-base font-bold text-slate-900 dark:text-slate-100"
              >
                👤 Профиль · {sign.symbol} {profile.name}
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Актуально по МСК: {formatRuDate(mskDate)} · {mskTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть профиль"
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auto-save badge */}
        <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 text-xs">
          <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            {saveStatus === 'saving' ? 'Сохраняем изменения...' : 'Автосохранение включено'}
          </span>
          <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
            {profile.lastSentMskDate === mskDate ? 'Доставлено сегодня' : 'Ждёт отправки'}
          </span>
        </div>

        {/* Editable fields (auto-saved on change) */}
        <div className="space-y-4">
          <div>
            <label
              htmlFor="profile-modal-name"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Имя или псевдоним
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="profile-modal-name"
                type="text"
                value={profile.name}
                onChange={(e) => onUpdateProfile({ name: e.target.value })}
                placeholder="Введите имя или псевдоним"
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-modal-zodiac"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Знак зодиака
            </label>
            <select
              id="profile-modal-zodiac"
              value={profile.zodiacKey}
              onChange={(e) => onUpdateProfile({ zodiacKey: e.target.value as ZodiacKey })}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {ZODIAC_LIST.map((item) => (
                <option key={item.key} value={item.key}>
                  {item.symbol} {item.ruName} ({item.dateRange})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="profile-modal-city"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              Город для прогноза погоды (Волгоградская обл.)
            </label>
            <select
              id="profile-modal-city"
              value={normalizeVolgogradCity(profile.weatherCityKey)}
              onChange={(e) =>
                onUpdateProfile({ weatherCityKey: e.target.value as VolgogradCityKey })
              }
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            >
              {VOLGOGRAD_CITIES.map((city) => (
                <option key={city.key} value={city.key}>
                  {city.name}
                </option>
              ))}
            </select>
          </div>

          {/* Theme Accent Shade Picker (saved per user) */}
          <div>
            <span
              id="profile-theme-label"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
            >
              <Palette className="w-3.5 h-3.5 text-slate-400" />
              Оттенок темы оформления
            </span>
            <div
              role="radiogroup"
              aria-labelledby="profile-theme-label"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {THEME_ACCENTS.map((shade) => {
                const selected = profile.themeColor === shade.key;
                return (
                  <button
                    key={shade.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onUpdateProfile({ themeColor: shade.key })}
                    className={`flex items-center gap-2 px-2.5 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      selected
                        ? 'accent-soft shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: shade.swatchHex }}
                    />
                    <span className="truncate">{shade.ruName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Auto-send settings per person */}
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Автоотправка гороскопа (МСК)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {profile.autoSendEnabled
                    ? `Согласие активно · выпуск в ${profile.notifyTime} МСК`
                    : 'Рассылка отключена для этого профиля'}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Переключить автоотправку гороскопа"
                aria-checked={profile.autoSendEnabled}
                onClick={() => onUpdateProfile({ autoSendEnabled: !profile.autoSendEnabled })}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  profile.autoSendEnabled ? 'accent-btn' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                    profile.autoSendEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-700">
              <label
                htmlFor="profile-modal-time"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Время отправки
              </label>
              <select
                id="profile-modal-time"
                value={profile.notifyTime}
                onChange={(e) => onUpdateProfile({ notifyTime: e.target.value })}
                className="px-2.5 py-1.5 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                {['06:00', '07:00', '08:00', '08:30', '09:00', '10:00', '12:00', '18:00', '21:00'].map(
                  (t) => (
                    <option key={t} value={t}>
                      {t} (МСК)
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile({ autoSendEnabled: true });
                  onSendNow();
                  onClose();
                }}
                className="accent-btn inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Отправить за сегодня
              </button>
              <button
                type="button"
                onClick={() => onUpdateProfile({ autoSendEnabled: false })}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 rounded-lg transition-colors"
              >
                <BellOff className="w-3.5 h-3.5" />
                Отключить рассылку
              </button>
            </div>
          </div>
        </div>

        {/* Multi-person switcher */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Профили на устройстве ({allProfiles.length})
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartNewRegistration();
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
              style={{ color: 'var(--accent-text)' }}
            >
              <UserPlus className="w-3.5 h-3.5" />
              Новый человек
            </button>
          </div>

          {allProfiles.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {allProfiles.map((item) => {
                const itemSign = ZODIAC_MAP[item.zodiacKey];
                const active = item.id === profile.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSwitchProfile(item.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      active
                        ? 'accent-soft'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span>{itemSign.symbol}</span>
                    <span className="truncate max-w-[120px]">{item.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
