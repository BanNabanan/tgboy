import React, { useState } from 'react';
import { Sparkles, UserCheck } from 'lucide-react';
import {
  ZODIAC_LIST,
  ZodiacKey,
  formatRuDate,
  getMoscowDateKey,
} from '../utils/horoscopeLogic';

interface MiniRegistrationProps {
  onComplete: (data: {
    name: string;
    zodiacKey: ZodiacKey;
    autoSendEnabled: boolean;
    notifyTime: string;
  }) => void;
}

export const MiniRegistration: React.FC<MiniRegistrationProps> = ({ onComplete }) => {
  const [name, setName] = useState('');
  const [zodiacKey, setZodiacKey] = useState<ZodiacKey>('leo');
  const [autoSendEnabled, setAutoSendEnabled] = useState(true);
  const [notifyTime, setNotifyTime] = useState('08:00');
  const [error, setError] = useState<string | null>(null);

  const mskDateLabel = formatRuDate(getMoscowDateKey());

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) {
      setError('Пожалуйста, введите имя или псевдоним.');
      return;
    }
    setError(null);
    onComplete({
      name: cleaned,
      zodiacKey,
      autoSendEnabled,
      notifyTime,
    });
  }

  return (
    <div className="max-w-lg mx-auto py-4 sm:py-8">
      <section
        aria-labelledby="mini-reg-title"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-6 sm:p-8 space-y-6 transition-colors"
      >
        <div className="space-y-2 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h1
            id="mini-reg-title"
            className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight"
          >
            Мини-регистрация
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Укажите имя или псевдоним и ваш знак зодиака — гороскоп всегда будет открываться на актуальный день по МСК ({mskDateLabel}).
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div>
            <label
              htmlFor="reg-name-input"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Имя или псевдоним
            </label>
            <input
              id="reg-name-input"
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Например: Алина или Звёздный гость"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
            />
            {error && (
              <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                {error}
              </p>
            )}
          </div>

          <div>
            <span
              id="reg-zodiac-label"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2"
            >
              Ваш знак зодиака
            </span>
            <div
              role="radiogroup"
              aria-labelledby="reg-zodiac-label"
              className="grid grid-cols-3 sm:grid-cols-4 gap-2"
            >
              {ZODIAC_LIST.map((sign) => {
                const selected = zodiacKey === sign.key;
                return (
                  <button
                    key={sign.key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setZodiacKey(sign.key)}
                    className={`flex flex-col items-center justify-center px-2 py-2.5 rounded-xl border text-center transition-colors ${
                      selected
                        ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <span className="text-lg leading-none">{sign.symbol}</span>
                    <span className="mt-1 text-xs font-medium leading-tight">{sign.ruName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Автоотправка гороскопа по МСК
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Ежедневный выпуск автоматически приходит в мини-чат
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Автоотправка гороскопа по МСК"
                aria-checked={autoSendEnabled}
                onClick={() => setAutoSendEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  autoSendEnabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                    autoSendEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {autoSendEnabled && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-slate-700">
                <label
                  htmlFor="reg-notify-time"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Время автоотправки (МСК)
                </label>
                <select
                  id="reg-notify-time"
                  value={notifyTime}
                  onChange={(e) => setNotifyTime(e.target.value)}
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
            )}
          </div>

          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-xs"
          >
            <UserCheck className="w-4 h-4" />
            <span>Продолжить к гороскопу</span>
          </button>
        </form>
      </section>
    </div>
  );
};
