import React, { useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { ZODIAC_LIST, ZodiacKey } from '../utils/horoscopeLogic';

export interface CacheStatusItem {
  cacheKey: string;
  dateStr: string;
  zodiacKey: ZodiacKey;
  zodiacRu: string;
  zodiacSymbol: string;
  holidayTitle: string;
  holidaySource: string;
  horoscopeSource: string;
  energyPct: number;
  luckPct: number;
  cachedAt: string;
}

interface SchedulerCacheViewProps {
  items: CacheStatusItem[];
  onRefresh: () => Promise<void>;
  onClearCache: () => Promise<void>;
}

export const SchedulerCacheView: React.FC<SchedulerCacheViewProps> = ({
  items,
  onRefresh,
  onClearCache,
}) => {
  const [warming, setWarming] = useState(false);

  async function handleWarmAllSigns() {
    setWarming(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      await Promise.all(
        ZODIAC_LIST.slice(0, 4).map((z) =>
          fetch(`/api/horoscope/today?sign=${z.key}&date=${today}`)
        )
      );
      await onRefresh();
    } finally {
      setWarming(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Механизм авто-рассылки</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            APScheduler · 60 сек
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Каждую минуту проверяет локальное время каждого пользователя и отправляет выпуск один раз в сутки.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Статичность внутри дня</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            SQLite (date, sign)
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Первый запрос за дату загружает праздник и прогноз из Интернета, остальные клики берут запись из кэша.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Записей в кэше симулятора</div>
          <div className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {items.length}
          </div>
          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Очищается автоматически при наступлении новой даты (00:00 по локальному времени).
          </p>
        </div>
      </div>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Состояние дневного кэша</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Реальные данные, уже сохранённые для повторного открытия по кнопке «Мой гороскоп на сегодня»
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={warming}
              onClick={handleWarmAllSigns}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${warming ? 'animate-spin' : ''}`} />
              Предзагрузить 4 знака
            </button>
            <button
              type="button"
              onClick={onClearCache}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950/80 rounded-lg transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Сбросить кэш
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              В кэше симулятора пока нет записей. Нажмите «Предзагрузить 4 знака» или откройте гороскоп в симуляторе.
            </p>
            <button
              type="button"
              disabled={warming}
              onClick={handleWarmAllSigns}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
            >
              Загрузить данные из Интернета
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4">Дата</th>
                  <th className="py-2.5 px-4">Знак</th>
                  <th className="py-2.5 px-4">Праздник из Интернета</th>
                  <th className="py-2.5 px-4">Источники</th>
                  <th className="py-2.5 px-4 text-right">Энергия</th>
                  <th className="py-2.5 px-4 text-right">Удача</th>
                  <th className="py-2.5 px-4 text-right">Кэширован</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                {items.map((item) => (
                  <tr key={item.cacheKey} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50">
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      {item.dateStr}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {item.zodiacSymbol} {item.zodiacRu}
                    </td>
                    <td className="py-2.5 px-4 max-w-xs truncate" title={item.holidayTitle}>
                      {item.holidayTitle}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {item.holidaySource} · {item.horoscopeSource}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {item.energyPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                      {item.luckPct}%
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {item.cachedAt}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
