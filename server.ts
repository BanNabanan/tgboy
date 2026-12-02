import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  DailyHoroscopePayload,
  FestiveThemeKey,
  UserProfile,
  VOLGOGRAD_CITY_MAP,
  VolgogradCityKey,
  WeatherDayForecast,
  WeatherForecastPayload,
  ZODIAC_MAP,
  ZodiacKey,
  computeDeterministicStats,
  describeWmoWeatherCode,
  getCacheKey,
  getMoscowDateKey,
  getMoscowTimeHHMM,
  hpaToMmHg,
  isValidVolgogradCity,
  normalizeThemeAccent,
  normalizeVolgogradCity,
  seasonThemeForDate,
  shouldAutoSendForProfile,
} from './src/utils/horoscopeLogic';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const PYTHON_BOT_DIR = path.resolve(process.cwd(), 'python_bot');

const FILE_DESCRIPTIONS: Record<string, { role: string; language: string }> = {
  'bot.py': { role: 'Точка входа, aiogram 3 хендлеры и APScheduler рассылка', language: 'python' },
  'backup.py': { role: 'Авто-бэкап БД файлом becap2.db в ТГК и восстановление при старте', language: 'python' },
  'keep_alive.py': { role: 'Отдельная HTTP-затычка для Render.com (пинг каждые 4 минуты)', language: 'python' },
  'internet_fetcher.py': { role: 'Загрузка праздников и гороскопа из Интернета + расчёт статистики', language: 'python' },
  'formatter.py': { role: 'Праздничное HTML-оформление сообщений для Telegram', language: 'python' },
  'database.py': { role: 'SQLite-хранилище подписчиков и статичного дневного кэша', language: 'python' },
  'config.py': { role: 'Знаки зодиака, переменные окружения и праздничные темы', language: 'python' },
  'requirements.txt': { role: 'Зависимости Python (aiogram, APScheduler, aiohttp, aiosqlite)', language: 'text' },
  '.env.example': { role: 'Шаблон конфигурации с токеном, BACKUP_CHAT_ID и becap2.db', language: 'bash' },
  'README.md': { role: 'Пошаговая инструкция по установке и запуску бота', language: 'markdown' },
};

const FILE_ORDER = [
  'bot.py',
  'backup.py',
  'keep_alive.py',
  'internet_fetcher.py',
  'formatter.py',
  'database.py',
  'config.py',
  'requirements.txt',
  '.env.example',
  'README.md',
];

const holidayCache = new Map<
  string,
  { holidayTitle: string; holidaySummary: string; holidaySource: string; themeKey: FestiveThemeKey }
>();
const horoscopeCache = new Map<string, DailyHoroscopePayload>();
const weatherCache = new Map<
  VolgogradCityKey,
  { expiresAt: number; payload: WeatherForecastPayload }
>();
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000;

const PROFILES_DATA_DIR = path.resolve(process.cwd(), 'data');
const PROFILES_DATA_FILE = path.join(PROFILES_DATA_DIR, 'profiles.json');
const profilesStore = new Map<string, UserProfile>();
const pendingAutoDispatchMap = new Map<string, DailyHoroscopePayload>();

function loadProfilesFromDisk() {
  try {
    if (!fs.existsSync(PROFILES_DATA_FILE)) return;
    const raw = fs.readFileSync(PROFILES_DATA_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as UserProfile[];
    if (Array.isArray(parsed)) {
      for (const p of parsed) {
        if (p && typeof p.id === 'string' && p.id && ZODIAC_MAP[p.zodiacKey]) {
          profilesStore.set(p.id, {
            ...p,
            themeColor: normalizeThemeAccent(p.themeColor),
            weatherCityKey: normalizeVolgogradCity(p.weatherCityKey),
          });
        }
      }
    }
  } catch {
    // Ignore malformed disk cache
  }
}

function saveProfilesToDisk() {
  try {
    fs.mkdirSync(PROFILES_DATA_DIR, { recursive: true });
    fs.writeFileSync(
      PROFILES_DATA_FILE,
      JSON.stringify(Array.from(profilesStore.values()), null, 2),
      'utf-8'
    );
  } catch {
    // Ignore write failure in read-only env
  }
}

loadProfilesFromDisk();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function fetchHolidayFromInternet(dateStr: string): Promise<{
  holidayTitle: string;
  holidaySummary: string;
  holidaySource: string;
  themeKey: FestiveThemeKey;
}> {
  const existing = holidayCache.get(dateStr);
  if (existing) return existing;

  const [, mmStr, ddStr] = dateStr.split('-');
  const mm = mmStr || '01';
  const dd = ddStr || '01';
  const fallbackTheme = seasonThemeForDate(dateStr);

  // 1. Wikipedia REST API (RU Holidays on this day)
  try {
    const wikiUrl = `https://ru.wikipedia.org/api/rest_v1/feed/onthisday/holidays/${mm}/${dd}`;
    const res = await fetch(wikiUrl, {
      headers: {
        'User-Agent': 'AstroFestiveTelegramBot/1.0',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        holidays?: Array<{ text?: string; pages?: Array<{ extract?: string }> }>;
      };
      const first = json.holidays?.[0];
      if (first?.text) {
        const rawExtract = first.pages?.[0]?.extract?.trim() || '';
        let summary =
          'Отличный повод наполнить сегодняшний день праздничным настроением и добрыми делами.';
        if (rawExtract) {
          if (rawExtract.length <= 200) {
            summary = rawExtract;
          } else {
            const cut = rawExtract.slice(0, 200);
            const lastSpace = cut.lastIndexOf(' ');
            summary = `${(lastSpace > 120 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:\s]+$/, '')}…`;
          }
        }
        const value = {
          holidayTitle: first.text.trim(),
          holidaySummary: summary,
          holidaySource: 'ru.wikipedia.org',
          themeKey: 'celebration' as FestiveThemeKey,
        };
        holidayCache.set(dateStr, value);
        return value;
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Calend.ru RSS fallback
  try {
    const rssRes = await fetch('https://www.calend.ru/img/export/today-holidays.rss', {
      headers: { 'User-Agent': 'AstroFestiveTelegramBot/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (rssRes.ok) {
      const xml = await rssRes.text();
      const titleMatch = xml.match(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const descMatch = xml.match(
        /<item>[\s\S]*?<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i
      );
      if (titleMatch?.[1]) {
        const cleanDesc = (descMatch?.[1] || '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
        const value = {
          holidayTitle: titleMatch[1].trim(),
          holidaySummary:
            cleanDesc.slice(0, 210) || 'Праздничный день по данным открытого календаря.',
          holidaySource: 'calend.ru',
          themeKey: 'celebration' as FestiveThemeKey,
        };
        holidayCache.set(dateStr, value);
        return value;
      }
    }
  } catch {
    // Fallback below
  }

  // 3. Gemini Search Grounding fallback if API key is present
  const ai = getGeminiClient();
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Назови один реальный праздник или памятную дату на ${dd}.${mm} (на русском языке). Ответь строго в формате: Название | Краткое праздничное описание в 1 предложении.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const text = (response.text || '').trim();
      if (text.includes('|')) {
        const [title, desc] = text.split('|').map((s) => s.trim());
        if (title) {
          const value = {
            holidayTitle: title,
            holidaySummary: desc || 'Праздничная дата из поиска.',
            holidaySource: 'Google Search Grounding',
            themeKey: 'celebration' as FestiveThemeKey,
          };
          holidayCache.set(dateStr, value);
          return value;
        }
      }
    } catch {
      // Fallback below
    }
  }

  const fallbackValue = {
    holidayTitle: `День гармонии и обновления (${dd}.${mm})`,
    holidaySummary:
      'Благоприятный календарный день для добрых перемен, вдохновляющих планов и тёплого общения.',
    holidaySource: 'Астрологический календарь',
    themeKey: fallbackTheme,
  };
  holidayCache.set(dateStr, fallbackValue);
  return fallbackValue;
}

async function fetchHoroscopeFromInternet(
  zodiacKey: ZodiacKey,
  dateStr: string
): Promise<{ text: string; source: string }> {
  // 1. Ignio XML Daily Feed
  try {
    const res = await fetch('https://ignio.com/r/export/utf/xml/daily/com.xml', {
      headers: { 'User-Agent': 'AstroFestiveTelegramBot/1.0' },
      signal: AbortSignal.timeout(4500),
    });
    if (res.ok) {
      const xml = await res.text();
      const signPattern = new RegExp(
        `<${zodiacKey}>[\\s\\S]*?<today>([\\s\\S]*?)<\\/today>[\\s\\S]*?<\\/${zodiacKey}>`,
        'i'
      );
      const match = xml.match(signPattern);
      if (match?.[1]) {
        const cleanText = match[1].replace(/\s+/g, ' ').trim();
        if (cleanText.length > 20) {
          return { text: cleanText, source: 'ignio.com (ежедневная лента)' };
        }
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Gemini Search Grounding fallback if API key is present
  const ai = getGeminiClient();
  const zodiac = ZODIAC_MAP[zodiacKey];
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Составь свежий, доброжелательный и практичный гороскоп на ${dateStr} для знака зодиака ${zodiac.ruName} (${zodiac.element}) объёмом 3-4 предложения на русском языке.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });
      const generated = (response.text || '').trim();
      if (generated.length > 30) {
        return { text: generated, source: 'Gemini + интернет-контекст' };
      }
    } catch {
      // Fallback below
    }
  }

  return {
    text: `Для знака ${zodiac.ruName} этот день откроет окно для точных и смелых решений. В первой половине дня стоит уделить внимание важным задачам и переговорам, а ближе к вечеру — порадовать себя приятной атмосферой и поддержкой близких.`,
    source: 'Локальный астро-резерв',
  };
}

async function buildOrGetDailyHoroscope(
  signParam: ZodiacKey,
  dateStr: string
): Promise<DailyHoroscopePayload> {
  const cacheKey = getCacheKey(dateStr, signParam);
  const cached = horoscopeCache.get(cacheKey);
  if (cached) {
    return { ...cached, fromCache: true };
  }

  const [holiday, horoscope] = await Promise.all([
    fetchHolidayFromInternet(dateStr),
    fetchHoroscopeFromInternet(signParam, dateStr),
  ]);

  const stats = computeDeterministicStats(dateStr, signParam);
  const payload: DailyHoroscopePayload = {
    dateStr,
    zodiacKey: signParam,
    holidayTitle: holiday.holidayTitle,
    holidaySummary: holiday.holidaySummary,
    holidaySource: holiday.holidaySource,
    horoscopeText: horoscope.text,
    horoscopeSource: horoscope.source,
    themeKey: holiday.themeKey,
    stats,
    fromCache: false,
    cachedAt: getMoscowTimeHHMM(),
  };
  horoscopeCache.set(cacheKey, payload);
  return payload;
}

async function fetchVolgogradWeather(cityKey: VolgogradCityKey): Promise<WeatherForecastPayload> {
  const cached = weatherCache.get(cityKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.payload, fromCache: true };
  }

  const city = VOLGOGRAD_CITY_MAP[cityKey];

  // 1. Primary free API: Open-Meteo (no API key required)
  try {
    const params = new URLSearchParams({
      latitude: String(city.lat),
      longitude: String(city.lon),
      current:
        'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,surface_pressure,wind_speed_10m',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
      wind_speed_unit: 'ms',
      timezone: 'Europe/Moscow',
      forecast_days: '3',
    });
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      headers: { 'User-Agent': 'SantaAstroWeatherApp/1.0' },
      signal: AbortSignal.timeout(5500),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          weather_code?: number;
          surface_pressure?: number;
          wind_speed_10m?: number;
        };
        daily?: {
          time?: string[];
          weather_code?: number[];
          temperature_2m_max?: number[];
          temperature_2m_min?: number[];
          precipitation_probability_max?: Array<number | null>;
        };
      };

      if (json.current && typeof json.current.temperature_2m === 'number') {
        const wCode = Number(json.current.weather_code ?? 0);
        const desc = describeWmoWeatherCode(wCode);
        const dailyTimes = json.daily?.time || [];
        const daily: WeatherDayForecast[] = dailyTimes.slice(0, 3).map((dateStr, idx) => {
          const dayCode = Number(json.daily?.weather_code?.[idx] ?? wCode);
          const dayDesc = describeWmoWeatherCode(dayCode);
          return {
            dateStr,
            weatherCode: dayCode,
            icon: dayDesc.icon,
            description: dayDesc.description,
            tempMin: Math.round(Number(json.daily?.temperature_2m_min?.[idx] ?? json.current!.temperature_2m!)),
            tempMax: Math.round(Number(json.daily?.temperature_2m_max?.[idx] ?? json.current!.temperature_2m!)),
            precipProbability: Math.round(Number(json.daily?.precipitation_probability_max?.[idx] ?? 0)),
          };
        });

        const payload: WeatherForecastPayload = {
          cityKey,
          cityName: city.name,
          regionName: 'Волгоградская область',
          temperatureC: Math.round(json.current.temperature_2m),
          apparentTemperatureC: Math.round(
            Number(json.current.apparent_temperature ?? json.current.temperature_2m)
          ),
          humidityPct: Math.round(Number(json.current.relative_humidity_2m ?? 60)),
          windSpeedMs: Number(Number(json.current.wind_speed_10m ?? 0).toFixed(1)),
          pressureMmHg: hpaToMmHg(Number(json.current.surface_pressure ?? 1013)),
          weatherCode: wCode,
          icon: desc.icon,
          description: desc.description,
          daily,
          source: 'Open-Meteo',
          updatedAtMsk: getMoscowTimeHHMM(),
          fromCache: false,
        };

        weatherCache.set(cityKey, {
          expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
          payload,
        });
        return payload;
      }
    }
  } catch {
    // Fallback to wttr.in below
  }

  // 2. Secondary free fallback: wttr.in JSON
  const wttrRes = await fetch(`https://wttr.in/${city.lat},${city.lon}?format=j1&lang=ru`, {
    headers: { 'User-Agent': 'SantaAstroWeatherApp/1.0' },
    signal: AbortSignal.timeout(5500),
  });
  if (!wttrRes.ok) {
    throw new Error(`Погодный сервис временно недоступен (${wttrRes.status})`);
  }

  const wttrJson = (await wttrRes.json()) as {
    current_condition?: Array<{
      temp_C?: string;
      FeelsLikeC?: string;
      humidity?: string;
      windspeedKmph?: string;
      pressure?: string;
      weatherCode?: string;
      lang_ru?: Array<{ value?: string }>;
    }>;
    weather?: Array<{
      date?: string;
      mintempC?: string;
      maxtempC?: string;
    }>;
  };

  const cur = wttrJson.current_condition?.[0];
  if (!cur) {
    throw new Error('Не удалось разобрать ответ погодного сервиса');
  }

  const tempC = Math.round(Number(cur.temp_C ?? 0));
  const feelsC = Math.round(Number(cur.FeelsLikeC ?? tempC));
  const windMs = Number((Number(cur.windspeedKmph ?? 0) / 3.6).toFixed(1));
  const ruDesc = cur.lang_ru?.[0]?.value?.trim() || 'Переменная облачность';
  const daily: WeatherDayForecast[] = (wttrJson.weather || []).slice(0, 3).map((d) => ({
    dateStr: d.date || getMoscowDateKey(),
    weatherCode: 2,
    icon: '🌤️',
    description: ruDesc,
    tempMin: Math.round(Number(d.mintempC ?? tempC)),
    tempMax: Math.round(Number(d.maxtempC ?? tempC)),
    precipProbability: 0,
  }));

  const payload: WeatherForecastPayload = {
    cityKey,
    cityName: city.name,
    regionName: 'Волгоградская область',
    temperatureC: tempC,
    apparentTemperatureC: feelsC,
    humidityPct: Math.round(Number(cur.humidity ?? 60)),
    windSpeedMs: windMs,
    pressureMmHg: hpaToMmHg(Number(cur.pressure ?? 1013)),
    weatherCode: Number(cur.weatherCode ?? 2),
    icon: '🌤️',
    description: ruDesc,
    daily,
    source: 'wttr.in',
    updatedAtMsk: getMoscowTimeHHMM(),
    fromCache: false,
  };

  weatherCache.set(cityKey, {
    expiresAt: Date.now() + WEATHER_CACHE_TTL_MS,
    payload,
  });
  return payload;
}

const ADMIN_PANEL_PASSWORD = process.env.ADMIN_PANEL_PASSWORD || '9892';

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post('/api/admin/verify', (req, res) => {
    const password = String(req.body?.password ?? '').trim();
    if (password === ADMIN_PANEL_PASSWORD) {
      res.json({ ok: true });
      return;
    }
    res.status(401).json({ ok: false, error: 'Неверный пароль' });
  });

  app.get('/api/python-files', (_req, res) => {
    try {
      const files = FILE_ORDER.filter((name) =>
        fs.existsSync(path.join(PYTHON_BOT_DIR, name))
      ).map((name) => {
        const content = fs.readFileSync(path.join(PYTHON_BOT_DIR, name), 'utf-8');
        const meta = FILE_DESCRIPTIONS[name] || { role: '', language: 'text' };
        return {
          name,
          content,
          role: meta.role,
          language: meta.language,
          lines: content.split('\n').length,
        };
      });
      res.json({ files });
    } catch (error) {
      res.status(500).json({ error: 'Не удалось прочитать файлы python_bot', details: String(error) });
    }
  });

  app.get('/api/download-zip', async (_req, res) => {
    try {
      const zip = new JSZip();
      const folder = zip.folder('astro_horoscope_bot');
      if (!folder) {
        res.status(500).json({ error: 'Ошибка создания архива' });
        return;
      }
      for (const name of FILE_ORDER) {
        const filePath = path.join(PYTHON_BOT_DIR, name);
        if (fs.existsSync(filePath)) {
          folder.file(name, fs.readFileSync(filePath, 'utf-8'));
        }
      }
      const buffer = await zip.generateAsync({ type: 'nodebuffer' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="astro_horoscope_bot.zip"');
      res.send(buffer);
    } catch (error) {
      res.status(500).json({ error: 'Ошибка генерации ZIP', details: String(error) });
    }
  });

  app.get('/api/horoscope/today', async (req, res) => {
    const signParam = String(req.query.sign || 'leo').toLowerCase() as ZodiacKey;
    if (!ZODIAC_MAP[signParam]) {
      res.status(400).json({ error: 'Некорректный знак зодиака' });
      return;
    }

    const rawDate = String(req.query.date || '');
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
      ? rawDate
      : getMoscowDateKey();

    const payload = await buildOrGetDailyHoroscope(signParam, dateStr);
    res.json(payload);
  });

  app.get('/api/weather', async (req, res) => {
    const rawCity = String(req.query.city || 'volgograd').trim();
    if (!isValidVolgogradCity(rawCity)) {
      res.status(400).json({
        error: 'Можно выбрать только город Волгоградской области',
      });
      return;
    }

    try {
      const payload = await fetchVolgogradWeather(rawCity);
      res.json(payload);
    } catch (error) {
      res.status(502).json({
        error: error instanceof Error ? error.message : 'Не удалось загрузить прогноз погоды',
      });
    }
  });

  app.get('/api/profiles', (_req, res) => {
    res.json({ profiles: Array.from(profilesStore.values()) });
  });

  app.get('/api/profiles/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    const profile = profilesStore.get(id);
    if (!profile) {
      res.status(404).json({ error: 'Профиль не найден' });
      return;
    }
    const pendingPayload = pendingAutoDispatchMap.get(id) || null;
    res.json({ profile, pendingPayload });
  });

  app.put('/api/profiles/:id', (req, res) => {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Некорректный ID профиля' });
      return;
    }

    const body = (req.body || {}) as Partial<UserProfile>;
    const existing = profilesStore.get(id);
    const zodiacKey =
      body.zodiacKey && ZODIAC_MAP[body.zodiacKey]
        ? body.zodiacKey
        : existing?.zodiacKey || 'leo';
    const name =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim().slice(0, 60)
        : existing?.name || 'Друг';
    const autoSendEnabled =
      typeof body.autoSendEnabled === 'boolean'
        ? body.autoSendEnabled
        : existing?.autoSendEnabled ?? true;
    const notifyTime =
      typeof body.notifyTime === 'string' && /^\d{2}:\d{2}$/.test(body.notifyTime)
        ? body.notifyTime
        : existing?.notifyTime || '08:00';
    const lastSentMskDate =
      body.lastSentMskDate !== undefined
        ? body.lastSentMskDate
        : existing?.lastSentMskDate ?? null;
    const themeColor =
      body.themeColor !== undefined
        ? normalizeThemeAccent(body.themeColor)
        : existing?.themeColor || 'blue';
    const weatherCityKey =
      body.weatherCityKey !== undefined
        ? normalizeVolgogradCity(body.weatherCityKey)
        : existing?.weatherCityKey || 'volgograd';

    const saved: UserProfile = {
      id,
      name,
      zodiacKey,
      themeColor,
      weatherCityKey,
      autoSendEnabled,
      notifyTime,
      lastSentMskDate,
      updatedAt: new Date().toISOString(),
    };

    profilesStore.set(id, saved);
    saveProfilesToDisk();
    res.json({ profile: saved });
  });

  app.post('/api/profiles/:id/ack-dispatch', (req, res) => {
    const id = String(req.params.id || '').trim();
    const profile = profilesStore.get(id);
    if (!profile) {
      res.status(404).json({ error: 'Профиль не найден' });
      return;
    }
    const mskDate = getMoscowDateKey();
    const updated: UserProfile = {
      ...profile,
      lastSentMskDate: mskDate,
      updatedAt: new Date().toISOString(),
    };
    profilesStore.set(id, updated);
    pendingAutoDispatchMap.delete(id);
    saveProfilesToDisk();
    res.json({ profile: updated });
  });

  app.get('/api/cache/status', (_req, res) => {
    const items = Array.from(horoscopeCache.values()).map((item) => ({
      cacheKey: getCacheKey(item.dateStr, item.zodiacKey),
      dateStr: item.dateStr,
      zodiacKey: item.zodiacKey,
      zodiacRu: ZODIAC_MAP[item.zodiacKey].ruName,
      zodiacSymbol: ZODIAC_MAP[item.zodiacKey].symbol,
      holidayTitle: item.holidayTitle,
      holidaySource: item.holidaySource,
      horoscopeSource: item.horoscopeSource,
      energyPct: item.stats.energyPct,
      luckPct: item.stats.luckPct,
      cachedAt: item.cachedAt,
    }));
    res.json({ count: items.length, items });
  });

  app.post('/api/cache/clear', (_req, res) => {
    horoscopeCache.clear();
    holidayCache.clear();
    res.json({ cleared: true });
  });

  // Background per-person MSK auto-send check every 30 seconds
  setInterval(async () => {
    const mskDate = getMoscowDateKey();
    const mskHHMM = getMoscowTimeHHMM();
    let changed = false;

    for (const profile of profilesStore.values()) {
      if (
        shouldAutoSendForProfile({
          profile,
          mskDate,
          mskHHMM,
        })
      ) {
        try {
          const payload = await buildOrGetDailyHoroscope(profile.zodiacKey, mskDate);
          pendingAutoDispatchMap.set(profile.id, payload);
          profilesStore.set(profile.id, {
            ...profile,
            lastSentMskDate: mskDate,
            updatedAt: new Date().toISOString(),
          });
          changed = true;
        } catch {
          // Will retry on next tick
        }
      }
    }

    if (changed) {
      saveProfilesToDisk();
    }
  }, 30_000);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AstroBot Studio listening on http://localhost:${PORT}`);
  });
}

startServer();
