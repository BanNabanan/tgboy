export type ZodiacKey =
  | 'aries'
  | 'taurus'
  | 'gemini'
  | 'cancer'
  | 'leo'
  | 'virgo'
  | 'libra'
  | 'scorpio'
  | 'sagittarius'
  | 'capricorn'
  | 'aquarius'
  | 'pisces';

export interface ZodiacMeta {
  key: ZodiacKey;
  ruName: string;
  symbol: string;
  element: 'Огонь' | 'Земля' | 'Воздух' | 'Вода';
  dateRange: string;
}

export const ZODIAC_LIST: ZodiacMeta[] = [
  { key: 'aries', ruName: 'Овен', symbol: '♈', element: 'Огонь', dateRange: '21 мар — 19 апр' },
  { key: 'taurus', ruName: 'Телец', symbol: '♉', element: 'Земля', dateRange: '20 апр — 20 май' },
  { key: 'gemini', ruName: 'Близнецы', symbol: '♊', element: 'Воздух', dateRange: '21 май — 20 июн' },
  { key: 'cancer', ruName: 'Рак', symbol: '♋', element: 'Вода', dateRange: '21 июн — 22 июл' },
  { key: 'leo', ruName: 'Лев', symbol: '♌', element: 'Огонь', dateRange: '23 июл — 22 авг' },
  { key: 'virgo', ruName: 'Дева', symbol: '♍', element: 'Земля', dateRange: '23 авг — 22 сен' },
  { key: 'libra', ruName: 'Весы', symbol: '♎', element: 'Воздух', dateRange: '23 сен — 22 окт' },
  { key: 'scorpio', ruName: 'Скорпион', symbol: '♏', element: 'Вода', dateRange: '23 окт — 21 ноя' },
  { key: 'sagittarius', ruName: 'Стрелец', symbol: '♐', element: 'Огонь', dateRange: '22 ноя — 21 дек' },
  { key: 'capricorn', ruName: 'Козерог', symbol: '♑', element: 'Земля', dateRange: '22 дек — 19 янв' },
  { key: 'aquarius', ruName: 'Водолей', symbol: '♒', element: 'Воздух', dateRange: '20 янв — 18 фев' },
  { key: 'pisces', ruName: 'Рыбы', symbol: '♓', element: 'Вода', dateRange: '19 фев — 20 мар' },
];

export const ZODIAC_MAP: Record<ZodiacKey, ZodiacMeta> = Object.fromEntries(
  ZODIAC_LIST.map((z) => [z.key, z])
) as Record<ZodiacKey, ZodiacMeta>;

export type FestiveThemeKey = 'winter' | 'spring' | 'summer' | 'autumn' | 'celebration';

export const FESTIVE_THEMES: Record<
  FestiveThemeKey,
  { garland: string; badge: string; wish: string }
> = {
  winter: {
    garland: '❄️✨🎄✨❄️✨🎄✨❄️',
    badge: '❄️ Зимнее торжество звёзд',
    wish: 'Пусть этот зимний день подарит тепло в сердце, яркие идеи и праздничное настроение!',
  },
  spring: {
    garland: '🌸✨🌿✨🌷✨🌿✨🌸',
    badge: '🌸 Весеннее обновление дня',
    wish: 'Пусть день расцветает добрыми встречами, лёгкостью и вдохновением!',
  },
  summer: {
    garland: '☀️✨🌻✨🌊✨🌻✨☀️',
    badge: '☀️ Солнечный праздник дня',
    wish: 'Пусть солнечная энергия зарядит вас уверенностью и принесёт яркие победы!',
  },
  autumn: {
    garland: '🍁✨🍂✨🕯️✨🍂✨🍁',
    badge: '🍂 Уютный праздник осени',
    wish: 'Пусть этот день принесёт богатые плоды ваших усилий и гармонию!',
  },
  celebration: {
    garland: '🎉✨🌟✨🎊✨🌟✨🎉',
    badge: '🎉 Праздничный астрологический выпуск',
    wish: 'Отмечайте этот день с улыбкой — звёзды сегодня на вашей стороне!',
  },
};

const LUCKY_COLORS_BY_ELEMENT: Record<ZodiacMeta['element'], string[]> = {
  Огонь: ['Рубиновый', 'Золотой', 'Янтарный', 'Коралловый', 'Терракотовый'],
  Земля: ['Изумрудный', 'Оливковый', 'Графитовый', 'Песочный', 'Малахитовый'],
  Воздух: ['Сапфировый', 'Лазурный', 'Серебристый', 'Жемчужный', 'Небесный'],
  Вода: ['Бирюзовый', 'Аметистовый', 'Морской волны', 'Лунно-белый', 'Индиго'],
};

const RU_MONTHS: Record<number, string> = {
  1: 'января',
  2: 'февраля',
  3: 'марта',
  4: 'апреля',
  5: 'мая',
  6: 'июня',
  7: 'июля',
  8: 'августа',
  9: 'сентября',
  10: 'октября',
  11: 'ноября',
  12: 'декабря',
};

const RU_WEEKDAYS: Record<number, string> = {
  0: 'воскресенье',
  1: 'понедельник',
  2: 'вторник',
  3: 'среда',
  4: 'четверг',
  5: 'пятница',
  6: 'суббота',
};

export interface DailyStats {
  energyPct: number;
  loveScore: number;
  careerScore: number;
  healthScore: number;
  luckPct: number;
  luckyNumber: number;
  luckyColor: string;
  luckyHours: string;
  compatibleSign: string;
}

export interface DailyHoroscopePayload {
  dateStr: string;
  zodiacKey: ZodiacKey;
  holidayTitle: string;
  holidaySummary: string;
  holidaySource: string;
  horoscopeText: string;
  horoscopeSource: string;
  themeKey: FestiveThemeKey;
  stats: DailyStats;
  fromCache: boolean;
  cachedAt: string;
}

function hashSeed(input: string, salt: number): number {
  let h = (0x811c9dc5 ^ salt) >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function getCacheKey(dateStr: string, zodiacKey: ZodiacKey): string {
  return `${dateStr}:${zodiacKey}`;
}

export function seasonThemeForDate(dateStr: string): FestiveThemeKey {
  const month = Number(dateStr.split('-')[1] || '1');
  if (month === 12 || month === 1 || month === 2) return 'winter';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  return 'autumn';
}

export function computeDeterministicStats(dateStr: string, zodiacKey: ZodiacKey): DailyStats {
  const base = `${dateStr}:${zodiacKey}`;
  const zodiac = ZODIAC_MAP[zodiacKey];
  const colors = LUCKY_COLORS_BY_ELEMENT[zodiac.element];
  const otherSigns = ZODIAC_LIST.filter((z) => z.key !== zodiacKey);

  const energyPct = 58 + (hashSeed(base, 11) % 41);
  const loveScore = Math.min(5.0, Number((3.2 + (hashSeed(base, 23) % 19) * 0.1).toFixed(1)));
  const careerScore = Math.min(5.0, Number((3.1 + (hashSeed(base, 37) % 20) * 0.1).toFixed(1)));
  const healthScore = Math.min(5.0, Number((3.3 + (hashSeed(base, 53) % 18) * 0.1).toFixed(1)));
  const luckPct = 62 + (hashSeed(base, 71) % 37);
  const luckyNumber = 1 + (hashSeed(base, 89) % 33);
  const luckyColor = colors[hashSeed(base, 101) % colors.length];
  const startHour = 9 + (hashSeed(base, 131) % 10);
  const pad = (n: number) => String(n).padStart(2, '0');
  const luckyHours = `${pad(startHour)}:00–${pad(startHour + 2)}:00`;
  const partner = otherSigns[hashSeed(base, 157) % otherSigns.length];

  return {
    energyPct,
    loveScore,
    careerScore,
    healthScore,
    luckPct,
    luckyNumber,
    luckyColor,
    luckyHours,
    compatibleSign: `${partner.symbol} ${partner.ruName}`,
  };
}

export function formatRuDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${d} ${RU_MONTHS[m]} ${y}, ${RU_WEEKDAYS[dt.getUTCDay()]}`;
}

export function renderProgressBar(pct: number, width = 10): string {
  const clamped = Math.max(0, Math.min(100, pct));
  const filled = Math.round((clamped / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

export function renderStars(score: number): string {
  const full = Math.max(0, Math.min(5, Math.round(score)));
  return '★'.repeat(full) + '☆'.repeat(5 - full);
}

export function shouldAutoDispatch(params: {
  notifyTime: string;
  currentHHMM: string;
  lastSentDate: string | null;
  todayStr: string;
  isActive: boolean;
}): boolean {
  if (!params.isActive) return false;
  if (params.lastSentDate === params.todayStr) return false;
  return params.notifyTime === params.currentHHMM;
}

export function formatTelegramPreviewLines(
  userName: string,
  payload: DailyHoroscopePayload,
  isAutoMorning: boolean
): {
  garland: string;
  badge: string;
  dateLabel: string;
  greeting: string;
  signLine: string;
  holidayLine: string;
  holidaySummary: string;
  horoscopeText: string;
  statsRows: Array<{ label: string; value: string }>;
  footerWish: string;
  sourceLine: string;
} {
  const zodiac = ZODIAC_MAP[payload.zodiacKey];
  const theme = FESTIVE_THEMES[payload.themeKey] || FESTIVE_THEMES.celebration;
  const cleanName = userName.trim() || 'Друг';

  return {
    garland: theme.garland,
    badge: theme.badge,
    dateLabel: formatRuDate(payload.dateStr),
    greeting: isAutoMorning
      ? `Доброе утро, ${cleanName}! Ваш утренний выпуск уже здесь.`
      : `${cleanName}, ваш индивидуальный гороскоп на сегодня!`,
    signLine: `${zodiac.symbol} ${zodiac.ruName} · Стихия: ${zodiac.element}`,
    holidayLine: payload.holidayTitle,
    holidaySummary: payload.holidaySummary,
    horoscopeText: payload.horoscopeText,
    statsRows: [
      {
        label: 'Энергия',
        value: `${renderProgressBar(payload.stats.energyPct)} ${payload.stats.energyPct}%`,
      },
      {
        label: 'Удача',
        value: `${renderProgressBar(payload.stats.luckPct)} ${payload.stats.luckPct}%`,
      },
      {
        label: 'Любовь',
        value: `${renderStars(payload.stats.loveScore)} (${payload.stats.loveScore}/5)`,
      },
      {
        label: 'Карьера',
        value: `${renderStars(payload.stats.careerScore)} (${payload.stats.careerScore}/5)`,
      },
      {
        label: 'Тонус',
        value: `${renderStars(payload.stats.healthScore)} (${payload.stats.healthScore}/5)`,
      },
    ],
    footerWish: theme.wish,
    sourceLine: `${payload.holidaySource} · ${payload.horoscopeSource}`,
  };
}

export type BotIntent =
  | 'horoscope'
  | 'invite'
  | 'holiday'
  | 'profile'
  | 'mailing'
  | 'settings'
  | 'start'
  | 'unknown';

export function classifyBotInput(rawText: string): BotIntent {
  const trimmed = rawText.trim().toLowerCase();
  if (!trimmed) return 'unknown';
  if (trimmed === '/start') return 'start';
  if (trimmed === '/invite' || trimmed === '/menu') return 'invite';
  if (trimmed === '/today' || trimmed === '/horoscope') return 'horoscope';
  if (trimmed === '/profile') return 'profile';
  if (trimmed === '/mailing') return 'mailing';

  const normalized = trimmed
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (
    normalized.includes('мой гороскоп на сегодня') ||
    normalized.includes('гороскоп на сегодня')
  ) {
    return 'horoscope';
  }
  if (
    normalized.includes('инвайт') ||
    normalized.includes('пригласить') ||
    normalized.includes('инлайн') ||
    normalized.includes('кнопк') ||
    normalized.includes('invite') ||
    normalized.includes('поделиться')
  ) {
    return 'invite';
  }
  if (normalized.includes('профил')) return 'profile';
  if (normalized.includes('рассылк')) return 'mailing';
  if (normalized.includes('праздник')) return 'holiday';
  if (normalized.includes('настройк')) return 'settings';
  return 'unknown';
}

export type ThemeAccentKey = 'blue' | 'emerald' | 'rose' | 'violet' | 'amber' | 'teal';

export interface ThemeAccentMeta {
  key: ThemeAccentKey;
  ruName: string;
  swatchHex: string;
}

export const THEME_ACCENTS: ThemeAccentMeta[] = [
  { key: 'blue', ruName: 'Сапфировый', swatchHex: '#2563eb' },
  { key: 'emerald', ruName: 'Изумрудный', swatchHex: '#059669' },
  { key: 'rose', ruName: 'Розовый', swatchHex: '#e11d48' },
  { key: 'violet', ruName: 'Фиолетовый', swatchHex: '#7c3aed' },
  { key: 'amber', ruName: 'Янтарный', swatchHex: '#d97706' },
  { key: 'teal', ruName: 'Бирюзовый', swatchHex: '#0d9488' },
];

export const THEME_ACCENT_MAP: Record<ThemeAccentKey, ThemeAccentMeta> = Object.fromEntries(
  THEME_ACCENTS.map((t) => [t.key, t])
) as Record<ThemeAccentKey, ThemeAccentMeta>;

export function normalizeThemeAccent(value: unknown): ThemeAccentKey {
  if (typeof value === 'string' && THEME_ACCENT_MAP[value as ThemeAccentKey]) {
    return value as ThemeAccentKey;
  }
  return 'blue';
}

export interface UserProfile {
  id: string;
  name: string;
  zodiacKey: ZodiacKey;
  themeColor: ThemeAccentKey;
  autoSendEnabled: boolean;
  notifyTime: string;
  lastSentMskDate: string | null;
  updatedAt: string;
}

export function getMoscowDateKey(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Moscow',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) {
      return `${y}-${m}-${d}`;
    }
  } catch {
    // Fallback to UTC+3 offset
  }
  const mskMs = now.getTime() + 3 * 60 * 60 * 1000;
  return new Date(mskMs).toISOString().slice(0, 10);
}

export function getMoscowTimeHHMM(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Europe/Moscow',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p) => p.type === 'hour')?.value;
    const mm = parts.find((p) => p.type === 'minute')?.value;
    if (hh && mm) {
      return `${hh.padStart(2, '0')}:${mm.padStart(2, '0')}`;
    }
  } catch {
    // Fallback to UTC+3 offset
  }
  const mskMs = now.getTime() + 3 * 60 * 60 * 1000;
  return new Date(mskMs).toISOString().slice(11, 16);
}

export function shouldAutoSendForProfile(params: {
  profile: Pick<UserProfile, 'autoSendEnabled' | 'notifyTime' | 'lastSentMskDate'>;
  mskDate: string;
  mskHHMM: string;
}): boolean {
  const { profile, mskDate, mskHHMM } = params;
  if (!profile.autoSendEnabled) return false;
  if (profile.lastSentMskDate === mskDate) return false;
  return mskHHMM >= profile.notifyTime;
}

export function isValidUserProfile(raw: unknown): raw is UserProfile {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.length > 0 &&
    typeof obj.name === 'string' &&
    obj.name.trim().length > 0 &&
    typeof obj.zodiacKey === 'string' &&
    Boolean(ZODIAC_MAP[obj.zodiacKey as ZodiacKey]) &&
    typeof obj.autoSendEnabled === 'boolean' &&
    typeof obj.notifyTime === 'string' &&
    (obj.lastSentMskDate === null || typeof obj.lastSentMskDate === 'string') &&
    typeof obj.updatedAt === 'string'
  );
}

export function parseStoredProfiles(rawJson: string | null): UserProfile[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidUserProfile).map((profile) => ({
      ...profile,
      themeColor: normalizeThemeAccent(profile.themeColor),
    }));
  } catch {
    return [];
  }
}
