import React, { useEffect, useRef, useState } from 'react';
import {
  BellOff,
  Calendar,
  CheckCircle2,
  Clock,
  RefreshCw,
  Send,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  DailyHoroscopePayload,
  ZODIAC_LIST,
  ZODIAC_MAP,
  ZodiacKey,
  classifyBotInput,
  formatRuDate,
  formatTelegramPreviewLines,
} from '../utils/horoscopeLogic';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  time: string;
  text?: string;
  horoscope?: {
    payload: DailyHoroscopePayload;
    userName: string;
    isAutoMorning: boolean;
  };
  holidayOnly?: {
    dateLabel: string;
    title: string;
    summary: string;
    source: string;
  };
  showZodiacPicker?: boolean;
  showInviteButtons?: boolean;
  showMailingConsentButtons?: boolean;
  showProfileEditor?: boolean;
}

interface TelegramSimulatorProps {
  onCacheUpdated: () => void;
}

const BOT_AVATAR_URL = '/src/assets/images/bot_astro_avatar_1796173033708.jpg';

function nowHHMM(): string {
  return new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export const TelegramSimulator: React.FC<TelegramSimulatorProps> = ({ onCacheUpdated }) => {
  const [userName, setUserName] = useState('Алина');
  const [zodiacKey, setZodiacKey] = useState<ZodiacKey>('leo');
  const [notifyTime, setNotifyTime] = useState('08:00');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [showMailingConsentModal, setShowMailingConsentModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [inviteCopied, setInviteCopied] = useState<string | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const latestMessageRef = useRef<HTMLDivElement | null>(null);
  const didAutoFetchRef = useRef(false);

  useEffect(() => {
    latestMessageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [messages.length, isLoading]);

  async function requestTodayHoroscope(
    targetSign: ZodiacKey,
    userTriggerText: string | null,
    isAutoMorning: boolean,
    overrideDate?: string,
    overrideName?: string
  ) {
    setErrorMsg(null);
    const currentTime = nowHHMM();
    const effectiveDate = overrideDate || selectedDate;
    const effectiveName = overrideName ?? userName;

    if (userTriggerText) {
      setMessages((prev) => [
        ...prev,
        {
          id: `u-${Date.now()}-${Math.random()}`,
          sender: 'user',
          time: currentTime,
          text: userTriggerText,
        },
      ]);
    }

    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        sign: targetSign,
        date: effectiveDate,
      });
      const res = await fetch(`/api/horoscope/today?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Ошибка сервера: ${res.status}`);
      }
      const payload = (await res.json()) as DailyHoroscopePayload;
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}-${Math.random()}`,
          sender: 'bot',
          time: isAutoMorning ? notifyTime : currentTime,
          horoscope: {
            payload,
            userName: effectiveName,
            isAutoMorning,
          },
        },
      ]);
      onCacheUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось загрузить гороскоп');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (didAutoFetchRef.current) return;
    didAutoFetchRef.current = true;
    void requestTodayHoroscope('leo', null, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleHolidayButton() {
    setErrorMsg(null);
    const currentTime = nowHHMM();
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', time: currentTime, text: '🎉 Праздник дня' },
    ]);
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/horoscope/today?sign=${encodeURIComponent(zodiacKey)}&date=${encodeURIComponent(selectedDate)}`
      );
      if (!res.ok) throw new Error(`Ошибка сервера: ${res.status}`);
      const payload = (await res.json()) as DailyHoroscopePayload;
      setMessages((prev) => [
        ...prev,
        {
          id: `b-hol-${Date.now()}`,
          sender: 'bot',
          time: currentTime,
          holidayOnly: {
            dateLabel: formatRuDate(payload.dateStr),
            title: payload.holidayTitle,
            summary: payload.holidaySummary,
            source: payload.holidaySource,
          },
        },
      ]);
      onCacheUpdated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось получить праздник дня');
    } finally {
      setIsLoading(false);
    }
  }

  function handleProfileButton(triggerText: string | null = '👤 Профиль') {
    const sign = ZODIAC_MAP[zodiacKey];
    const currentTime = nowHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-prof-${Date.now()}`, sender: 'user' as const, time: currentTime, text: triggerText }]
        : []),
      {
        id: `b-prof-${Date.now()}`,
        sender: 'bot',
        time: currentTime,
        text:
          `👤 Ваш профиль:\n` +
          `• Имя: ${userName.trim() || 'Друг'}\n` +
          `• Знак зодиака: ${sign.symbol} ${sign.ruName}\n` +
          `• На какую дату: ${formatRuDate(selectedDate)}\n` +
          `• Утренняя рассылка: ${autoEnabled ? `включена (${notifyTime})` : 'отключена'}`,
        showProfileEditor: true,
        showZodiacPicker: true,
      },
    ]);
  }

  function handleMailingConsentPromptInChat(triggerText: string | null = '🌅 Утренняя рассылка') {
    const sign = ZODIAC_MAP[zodiacKey];
    const currentTime = nowHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-mail-${Date.now()}`, sender: 'user' as const, time: currentTime, text: triggerText }]
        : []),
      {
        id: `b-mail-${Date.now()}`,
        sender: 'bot',
        time: currentTime,
        text:
          `🌅 Запрос согласия на утреннюю рассылку\n\n` +
          `Хотите ежедневно в ${notifyTime} (МСК) получать праздничный гороскоп для ${userName.trim() || 'вас'} (${sign.symbol} ${sign.ruName})?\n` +
          `Текущий статус: ${autoEnabled ? 'включена ✅' : 'отключена 🔕'}`,
        showMailingConsentButtons: true,
      },
    ]);
  }

  function handleGrantMailingConsent(fromModal: boolean) {
    setAutoEnabled(true);
    if (fromModal) {
      setShowMailingConsentModal(false);
    }
    void requestTodayHoroscope(zodiacKey, '✅ Согласен получать утреннюю рассылку', true);
  }

  function handleDeclineMailingConsent(fromModal: boolean) {
    setAutoEnabled(false);
    if (fromModal) {
      setShowMailingConsentModal(false);
    }
    const currentTime = nowHHMM();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-dec-${Date.now()}`,
        sender: 'user',
        time: currentTime,
        text: '🔕 Отключить рассылку',
      },
      {
        id: `b-dec-${Date.now()}`,
        sender: 'bot',
        time: currentTime,
        text: '🔕 Ежедневная утренняя рассылка отключена. Вы можете включить её снова в любой момент через «🌅 Утренняя рассылка» или нажать «🔮 Мой гороскоп на сегодня».',
      },
    ]);
  }

  function handleInviteButton(triggerText: string | null = '💌 Инвайт и кнопки') {
    const currentTime = nowHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-inv-${Date.now()}`, sender: 'user' as const, time: currentTime, text: triggerText }]
        : []),
      {
        id: `b-inv-${Date.now()}`,
        sender: 'bot',
        time: currentTime,
        text: '💌 Пригласите друзей и добавьте @my_super_santa26_bot в чаты!\n\nСсылка-приглашение:\nhttps://t.me/my_super_santa26_bot?start=invite',
        showInviteButtons: true,
      },
    ]);
  }

  async function handleCopyInviteLink(msgId: string, link: string) {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Fallback ignored
    }
    setInviteCopied(msgId);
    setTimeout(() => setInviteCopied(null), 1800);
  }

  function handleSendTypedMessage(e: React.FormEvent) {
    e.preventDefault();
    const raw = chatInput.trim();
    if (!raw || isLoading) return;
    setChatInput('');

    const intent = classifyBotInput(raw);
    if (intent === 'horoscope') {
      void requestTodayHoroscope(zodiacKey, raw, false);
      return;
    }
    if (intent === 'profile' || intent === 'settings') {
      handleProfileButton(raw);
      return;
    }
    if (intent === 'mailing') {
      handleMailingConsentPromptInChat(raw);
      return;
    }
    if (intent === 'invite') {
      handleInviteButton(raw);
      return;
    }
    if (intent === 'holiday') {
      void handleHolidayButton();
      return;
    }
    if (intent === 'start') {
      const t = nowHHMM();
      setMessages((prev) => [
        ...prev,
        { id: `u-s-${Date.now()}`, sender: 'user', time: t, text: raw },
        {
          id: `b-s-${Date.now()}`,
          sender: 'bot',
          time: t,
          text: `✨ Привет, ${userName.trim() || 'Друг'}! Выберите знак зодиака или напишите «мой гороскоп на сегодня»:`,
          showZodiacPicker: true,
          showInviteButtons: true,
        },
      ]);
      return;
    }

    const t = nowHHMM();
    setMessages((prev) => [
      ...prev,
      { id: `u-unk-${Date.now()}`, sender: 'user', time: t, text: raw },
      {
        id: `b-unk-${Date.now()}`,
        sender: 'bot',
        time: t,
        text: 'Напишите «мой гороскоп на сегодня», откройте «👤 Профиль» или выберите действие ниже:',
        showInviteButtons: true,
      },
    ]);
  }

  function handleSelectZodiacFromInline(key: ZodiacKey) {
    setZodiacKey(key);
    const sign = ZODIAC_MAP[key];
    void requestTodayHoroscope(key, `Выбран знак: ${sign.symbol} ${sign.ruName}`, false);
  }

  function handleResetChat() {
    setMessages([
      {
        id: `reset-${Date.now()}`,
        sender: 'bot',
        time: nowHHMM(),
        text: 'Диалог обновлён. Заполните профиль слева или напишите «мой гороскоп на сегодня».',
        showZodiacPicker: true,
        showInviteButtons: true,
      },
    ]);
  }

  const activeSign = ZODIAC_MAP[zodiacKey];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
      {/* Left Profile & Dispatch Panel */}
      <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors">
        <div className="space-y-5">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight text-balance">
              Индивидуальный ежедневный гороскоп
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Настройте ваш профиль, выберите дату выпуска и управляйте согласием на ежедневную утреннюю рассылку.
            </p>
          </div>

          <div className="h-px bg-slate-100 dark:bg-slate-800" />

          {/* Profile Block */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                👤 Профиль
              </h2>
              <button
                type="button"
                onClick={() => handleProfileButton('👤 Профиль')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Показать в чате
              </button>
            </div>

            <div>
              <label htmlFor="sim-user-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Имя
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sim-user-name"
                  type="text"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="Введите ваше имя"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="sim-zodiac" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Знак зодиака
              </label>
              <select
                id="sim-zodiac"
                value={zodiacKey}
                onChange={(e) => setZodiacKey(e.target.value as ZodiacKey)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
              >
                {ZODIAC_LIST.map((sign) => (
                  <option key={sign.key} value={sign.key}>
                    {sign.symbol} {sign.ruName} ({sign.dateRange})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="sim-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  На какую дату
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="sim-date"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full pl-9 pr-2.5 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sim-time" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Время рассылки
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <select
                    id="sim-time"
                    value={notifyTime}
                    onChange={(e) => setNotifyTime(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 dark:focus:border-blue-500"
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
              </div>
            </div>

            <div className="flex items-center justify-between py-2">
              <div>
                <span className="text-sm text-slate-700 dark:text-slate-300 block">
                  Ежедневная утренняя рассылка
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {autoEnabled ? 'Согласие активно' : 'Рассылка отключена'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoEnabled}
                onClick={() => setAutoEnabled((v) => !v)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  autoEnabled ? 'bg-blue-600' : 'bg-slate-200 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition ${
                    autoEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => setShowMailingConsentModal(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4 shrink-0" />
            <span>Утренняя рассылка ({notifyTime})</span>
          </button>

          <button
            type="button"
            onClick={handleResetChat}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Очистить диалог
          </button>

          {errorMsg && (
            <p className="text-xs text-red-600 dark:text-red-400 pt-1" role="alert">
              {errorMsg}
            </p>
          )}
        </div>
      </section>

      {/* Right Telegram Client Viewport */}
      <section
        aria-label="Гороскоп"
        className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col min-h-[620px] max-h-[720px] transition-colors"
      >
        {/* Telegram Header */}
        <div className="px-4 py-3 bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!avatarFailed ? (
              <img
                src={BOT_AVATAR_URL}
                alt="Аватар бота Звёздный Вестник"
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-700"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-amber-400" />
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">
                @my_super_santa26_bot · Гороскоп дня
              </div>
              <div className="text-xs text-slate-300 truncate">
                {activeSign.symbol} {activeSign.ruName} · {autoEnabled ? `авто-выпуск в ${notifyTime}` : 'рассылка отключена'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setMessages((prev) => [
                ...prev,
                {
                  id: `start-${Date.now()}`,
                  sender: 'user',
                  time: nowHHMM(),
                  text: '/start',
                },
                {
                  id: `start-b-${Date.now()}`,
                  sender: 'bot',
                  time: nowHHMM(),
                  text: `✨ Привет, ${userName.trim() || 'Друг'}! Заполните профиль или нажмите «🔮 Мой гороскоп на сегодня»:`,
                  showZodiacPicker: true,
                },
              ])
            }
            className="px-3 py-1.5 text-xs font-mono text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            /start
          </button>
        </div>

        {/* Chat Messages Area */}
        <div
          className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100 dark:bg-slate-950 transition-colors"
          data-testid="telegram-chat-feed"
        >
          {messages.map((msg, idx) => {
            const isLast = idx === messages.length - 1;
            const wrapRef = isLast ? latestMessageRef : undefined;
            if (msg.sender === 'user') {
              return (
                <div key={msg.id} ref={wrapRef} className="flex justify-end">
                  <div className="max-w-[82%] bg-blue-600 text-white rounded-xl rounded-br-sm px-3.5 py-2 text-sm">
                    <p className="whitespace-pre-line">{msg.text}</p>
                    <div className="text-[11px] text-blue-100 text-right mt-1 font-mono tabular-nums">
                      {msg.time}
                    </div>
                  </div>
                </div>
              );
            }

            if (msg.horoscope) {
              const formatted = formatTelegramPreviewLines(
                msg.horoscope.userName,
                msg.horoscope.payload,
                msg.horoscope.isAutoMorning
              );
              const { payload } = msg.horoscope;
              return (
                <div key={msg.id} ref={wrapRef} className="flex justify-start">
                  <article className="max-w-[92%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl rounded-bl-sm px-4 py-3.5 text-sm text-slate-800 dark:text-slate-200 space-y-2.5">
                    <div className="text-xs text-amber-700 dark:text-amber-400 font-medium tracking-wide">
                      {formatted.garland}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{formatted.badge}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatted.dateLabel} ·{' '}
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {payload.fromCache ? 'Статичный кэш дня' : 'Свежие данные из Интернета'}
                        </span>
                      </div>
                    </div>

                    <p className="text-slate-900 dark:text-slate-100 font-medium">{formatted.greeting}</p>
                    <div className="text-xs text-slate-600 dark:text-slate-400">{formatted.signLine}</div>

                    <div className="bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 rounded-lg p-2.5 space-y-1">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                        🎉 Праздник дня: {formatted.holidayLine}
                      </div>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90 leading-relaxed">
                        {formatted.holidaySummary}
                      </p>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/80 rounded-lg p-3">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        🔮 Прогноз дня:
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                        {formatted.horoscopeText}
                      </p>
                    </div>

                    <div className="space-y-1 pt-1">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        📊 Статистика дня (неизменна до полуночи):
                      </div>
                      <div className="grid grid-cols-1 gap-1 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 rounded-lg p-2.5">
                        {formatted.statsRows.map((row) => (
                          <div key={row.label} className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 dark:text-slate-400">{row.label}:</span>
                            <span className="font-medium text-slate-900 dark:text-slate-100">{row.value}</span>
                          </div>
                        ))}
                        <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-sans text-slate-600 dark:text-slate-400">
                          <span>
                            Число: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{payload.stats.luckyNumber}</strong> · Цвет:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">{payload.stats.luckyColor}</strong>
                          </span>
                          <span>
                            Пик: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{payload.stats.luckyHours}</strong> · Пара:{' '}
                            <strong className="text-slate-900 dark:text-slate-100">{payload.stats.compatibleSign}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs italic text-slate-600 dark:text-slate-400">{formatted.footerWish}</p>

                    <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-slate-400 dark:text-slate-500 border-t border-slate-100 dark:border-slate-800">
                      <span className="truncate">Источники: {formatted.sourceLine}</span>
                      <span className="font-mono tabular-nums shrink-0">{msg.time}</span>
                    </div>

                    <div className="pt-1.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          requestTodayHoroscope(zodiacKey, '🔮 Мой гороскоп на сегодня', false)
                        }
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
                      >
                        🔮 Гороскоп дня
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyInviteLink(msg.id, 'https://t.me/my_super_santa26_bot?start=invite')}
                        className="px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
                      >
                        {inviteCopied === msg.id ? '✅ Ссылка скопирована' : '💌 Пригласить друга'}
                      </button>
                    </div>
                  </article>
                </div>
              );
            }

            if (msg.holidayOnly) {
              return (
                <div key={msg.id} ref={wrapRef} className="flex justify-start">
                  <div className="max-w-[88%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl rounded-bl-sm px-4 py-3 text-sm text-slate-800 dark:text-slate-200 space-y-1.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">{msg.holidayOnly.dateLabel}</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">🎉 {msg.holidayOnly.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{msg.holidayOnly.summary}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-1">
                      <span>Источник: {msg.holidayOnly.source}</span>
                      <span className="font-mono tabular-nums">{msg.time}</span>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} ref={wrapRef} className="flex justify-start">
                <div className="max-w-[88%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl rounded-bl-sm px-4 py-3 text-sm text-slate-800 dark:text-slate-200 space-y-2.5">
                  <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                  {msg.showProfileEditor && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          Имя
                        </label>
                        <input
                          type="text"
                          value={userName}
                          onChange={(e) => setUserName(e.target.value)}
                          placeholder="Ваше имя"
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                          На какую дату
                        </label>
                        <input
                          type="date"
                          value={selectedDate}
                          onChange={(e) => setSelectedDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                  )}

                  {msg.showZodiacPicker && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {ZODIAC_LIST.map((sign) => (
                        <button
                          key={sign.key}
                          type="button"
                          onClick={() => handleSelectZodiacFromInline(sign.key)}
                          className={`px-2 py-1.5 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate ${
                            zodiacKey === sign.key
                              ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {sign.symbol} {sign.ruName}
                        </button>
                      ))}
                    </div>
                  )}

                  {msg.showMailingConsentButtons && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => handleGrantMailingConsent(false)}
                        className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
                      >
                        ✅ Согласен получать
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineMailingConsent(false)}
                        className="px-3 py-2 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        🔕 Отключить рассылку
                      </button>
                    </div>
                  )}

                  {msg.showInviteButtons && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          requestTodayHoroscope(zodiacKey, 'мой гороскоп на сегодня', false)
                        }
                        className="sm:col-span-2 px-3 py-2 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 transition-colors whitespace-nowrap"
                      >
                        🔮 Мой гороскоп на сегодня
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyInviteLink(msg.id + '-friend', 'https://t.me/my_super_santa26_bot?start=invite')
                        }
                        className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        {inviteCopied === msg.id + '-friend'
                          ? '✅ Инвайт скопирован'
                          : '💌 Пригласить друга'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyInviteLink(msg.id + '-group', 'https://t.me/my_super_santa26_bot?startgroup=true')
                        }
                        className="px-3 py-2 text-xs font-medium rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap"
                      >
                        {inviteCopied === msg.id + '-group'
                          ? '✅ Ссылка в группу'
                          : '➕ Добавить в группу'}
                      </button>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 dark:text-slate-500 text-right font-mono tabular-nums">
                    {msg.time}
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div ref={latestMessageRef} className="flex justify-start">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                Загружаем свежие данные из Интернета...
              </div>
            </div>
          )}
        </div>

        {/* Telegram Text Input + Persistent Reply Keyboard */}
        <div className="bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-3 space-y-2 shrink-0 transition-colors">
          <form onSubmit={handleSendTypedMessage} className="flex items-center gap-2">
            <label htmlFor="tg-chat-input" className="sr-only">
              Сообщение боту
            </label>
            <input
              id="tg-chat-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Напишите: мой гороскоп на сегодня, профиль или /invite"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || isLoading}
              aria-label="Отправить сообщение боту"
              className="inline-flex items-center justify-center px-3 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg transition-colors shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              requestTodayHoroscope(zodiacKey, '🔮 Мой гороскоп на сегодня', false)
            }
            className="w-full py-2.5 px-4 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 rounded-lg text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors shadow-2xs disabled:opacity-60 whitespace-nowrap"
          >
            🔮 Мой гороскоп на сегодня
          </button>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => handleProfileButton('👤 Профиль')}
              className="py-2 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              👤 Профиль
            </button>
            <button
              type="button"
              onClick={() => handleMailingConsentPromptInChat('🌅 Утренняя рассылка')}
              className="py-2 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              🌅 Утренняя рассылка
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleHolidayButton}
              className="py-2 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-60 whitespace-nowrap truncate"
            >
              🎉 Праздник дня
            </button>
            <button
              type="button"
              onClick={() => handleInviteButton('💌 Инвайт и кнопки')}
              className="py-2 px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              💌 Инвайт и кнопки
            </button>
          </div>
        </div>
      </section>

      {/* Morning Mailing Consent Modal */}
      {showMailingConsentModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mailing-consent-title"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="mailing-consent-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  Согласие на утреннюю рассылку
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Текущий статус: {autoEnabled ? 'включена ✅' : 'отключена 🔕'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMailingConsentModal(false)}
                aria-label="Закрыть запрос согласия"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-lg p-3.5 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
              <p>
                Разрешить боту ежедневно в <strong className="text-slate-900 dark:text-slate-100">{notifyTime} (МСК)</strong> отправлять индивидуальный праздничный гороскоп?
              </p>
              <div className="text-slate-500 dark:text-slate-400 pt-1">
                Имя: <strong className="text-slate-800 dark:text-slate-200">{userName.trim() || 'Друг'}</strong> · Знак:{' '}
                <strong className="text-slate-800 dark:text-slate-200">{activeSign.symbol} {activeSign.ruName}</strong> · Дата:{' '}
                <strong className="text-slate-800 dark:text-slate-200">{formatRuDate(selectedDate)}</strong>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleDeclineMailingConsent(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-200 dark:border-rose-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <BellOff className="w-3.5 h-3.5" />
                Отключить рассылку
              </button>
              <button
                type="button"
                onClick={() => handleGrantMailingConsent(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Согласен — отправить
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
