import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  DailyHoroscopePayload,
  UserProfile,
  ZODIAC_LIST,
  ZODIAC_MAP,
  ZodiacKey,
  classifyBotInput,
  formatRuDate,
  formatTelegramPreviewLines,
  getMoscowDateKey,
  getMoscowTimeHHMM,
  shouldAutoSendForProfile,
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
  showOpenProfileButton?: boolean;
}

interface TelegramSimulatorProps {
  profile: UserProfile;
  sendNowTick: number;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onOpenProfile: () => void;
  onCacheUpdated: () => void;
}

const BOT_AVATAR_URL = '/src/assets/images/bot_astro_avatar_1796173033708.jpg';

export const TelegramSimulator: React.FC<TelegramSimulatorProps> = ({
  profile,
  sendNowTick,
  onUpdateProfile,
  onOpenProfile,
  onCacheUpdated,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [inviteCopied, setInviteCopied] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const chatFeedRef = useRef<HTMLDivElement | null>(null);
  const latestMessageRef = useRef<HTMLDivElement | null>(null);
  const loadedProfileIdRef = useRef<string | null>(null);
  const prevSendNowTickRef = useRef(sendNowTick);

  useEffect(() => {
    const feed = chatFeedRef.current;
    const target = latestMessageRef.current;
    if (!feed || !target) return;
    const top = Math.max(0, target.offsetTop - 12);
    feed.scrollTo({ top, behavior: 'smooth' });
  }, [messages.length, isLoading]);

  const ackAutoDispatch = useCallback(
    async (profileId: string, mskDate: string) => {
      onUpdateProfile({ lastSentMskDate: mskDate });
      try {
        await fetch(`/api/profiles/${encodeURIComponent(profileId)}/ack-dispatch`, {
          method: 'POST',
        });
      } catch {
        // Ignore network errors
      }
    },
    [onUpdateProfile]
  );

  const requestTodayHoroscope = useCallback(
    async (
      targetSign: ZodiacKey,
      userTriggerText: string | null,
      isAutoMorning: boolean,
      overrideName?: string
    ) => {
      setErrorMsg(null);
      const mskDate = getMoscowDateKey();
      const mskTime = getMoscowTimeHHMM();
      const effectiveName = overrideName ?? profile.name;

      if (userTriggerText) {
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${Date.now()}-${Math.random()}`,
            sender: 'user',
            time: mskTime,
            text: userTriggerText,
          },
        ]);
      }

      setIsLoading(true);
      try {
        const params = new URLSearchParams({
          sign: targetSign,
          date: mskDate,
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
            time: mskTime,
            horoscope: {
              payload,
              userName: effectiveName,
              isAutoMorning,
            },
          },
        ]);
        if (isAutoMorning) {
          void ackAutoDispatch(profile.id, mskDate);
        }
        onCacheUpdated();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось загрузить гороскоп');
      } finally {
        setIsLoading(false);
      }
    },
    [ackAutoDispatch, onCacheUpdated, profile.id, profile.name]
  );

  // When active person changes or mounts, load today's MSK horoscope cleanly
  useEffect(() => {
    if (loadedProfileIdRef.current === profile.id) return;
    loadedProfileIdRef.current = profile.id;
    setMessages([]);
    const mskDate = getMoscowDateKey();
    const isAutoMorning =
      profile.autoSendEnabled && profile.lastSentMskDate !== mskDate;
    void requestTodayHoroscope(profile.zodiacKey, null, isAutoMorning, profile.name);
  }, [profile.autoSendEnabled, profile.id, profile.lastSentMskDate, profile.name, profile.zodiacKey, requestTodayHoroscope]);

  // Triggered explicitly from Profile modal ("Отправить за сегодня")
  useEffect(() => {
    if (sendNowTick === prevSendNowTickRef.current) return;
    prevSendNowTickRef.current = sendNowTick;
    void requestTodayHoroscope(profile.zodiacKey, '🔮 Мой гороскоп на сегодня', false, profile.name);
  }, [profile.name, profile.zodiacKey, requestTodayHoroscope, sendNowTick]);

  // Background check every 30s for scheduled MSK auto-dispatch while app is open
  useEffect(() => {
    const interval = window.setInterval(async () => {
      const mskDate = getMoscowDateKey();
      const mskHHMM = getMoscowTimeHHMM();

      try {
        const res = await fetch(`/api/profiles/${encodeURIComponent(profile.id)}`);
        if (res.ok) {
          const data = (await res.json()) as {
            profile: UserProfile;
            pendingPayload?: DailyHoroscopePayload | null;
          };
          if (data.pendingPayload) {
            setMessages((prev) => [
              ...prev,
              {
                id: `b-auto-${Date.now()}`,
                sender: 'bot',
                time: mskHHMM,
                horoscope: {
                  payload: data.pendingPayload!,
                  userName: profile.name,
                  isAutoMorning: true,
                },
              },
            ]);
            void ackAutoDispatch(profile.id, mskDate);
            onCacheUpdated();
            return;
          }
        }
      } catch {
        // Fallback to client schedule check below
      }

      if (shouldAutoSendForProfile({ profile, mskDate, mskHHMM })) {
        void requestTodayHoroscope(profile.zodiacKey, null, true, profile.name);
      }
    }, 30_000);

    return () => window.clearInterval(interval);
  }, [ackAutoDispatch, onCacheUpdated, profile, requestTodayHoroscope]);

  async function handleHolidayButton() {
    setErrorMsg(null);
    const mskDate = getMoscowDateKey();
    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, sender: 'user', time: mskTime, text: '🎉 Праздник дня' },
    ]);
    setIsLoading(true);
    try {
      const res = await fetch(
        `/api/horoscope/today?sign=${encodeURIComponent(profile.zodiacKey)}&date=${encodeURIComponent(mskDate)}`
      );
      if (!res.ok) throw new Error(`Ошибка сервера: ${res.status}`);
      const payload = (await res.json()) as DailyHoroscopePayload;
      setMessages((prev) => [
        ...prev,
        {
          id: `b-hol-${Date.now()}`,
          sender: 'bot',
          time: mskTime,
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

  function handleProfileButtonInChat(triggerText: string | null = '👤 Профиль') {
    const sign = ZODIAC_MAP[profile.zodiacKey];
    const mskDate = getMoscowDateKey();
    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-prof-${Date.now()}`, sender: 'user' as const, time: mskTime, text: triggerText }]
        : []),
      {
        id: `b-prof-${Date.now()}`,
        sender: 'bot',
        time: mskTime,
        text:
          `👤 Ваш профиль:\n` +
          `• Имя: ${profile.name}\n` +
          `• Знак зодиака: ${sign.symbol} ${sign.ruName}\n` +
          `• Актуальный день (МСК): ${formatRuDate(mskDate)}\n` +
          `• Автоотправка: ${profile.autoSendEnabled ? `включена (${profile.notifyTime} МСК)` : 'отключена'}`,
        showOpenProfileButton: true,
        showZodiacPicker: true,
      },
    ]);
  }

  function handleMailingConsentPromptInChat(triggerText: string | null = '🌅 Утренняя рассылка') {
    const sign = ZODIAC_MAP[profile.zodiacKey];
    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-mail-${Date.now()}`, sender: 'user' as const, time: mskTime, text: triggerText }]
        : []),
      {
        id: `b-mail-${Date.now()}`,
        sender: 'bot',
        time: mskTime,
        text:
          `🌅 Автоотправка гороскопа по МСК\n\n` +
          `Получать ежедневный гороскоп для ${profile.name} (${sign.symbol} ${sign.ruName}) в ${profile.notifyTime} (МСК)?\n` +
          `Статус: ${profile.autoSendEnabled ? 'включена ✅' : 'отключена 🔕'}`,
        showMailingConsentButtons: true,
      },
    ]);
  }

  function handleGrantMailingConsent() {
    onUpdateProfile({ autoSendEnabled: true });
    void requestTodayHoroscope(
      profile.zodiacKey,
      '✅ Согласен на автоотправку по МСК',
      true,
      profile.name
    );
  }

  function handleDeclineMailingConsent() {
    onUpdateProfile({ autoSendEnabled: false });
    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      {
        id: `u-dec-${Date.now()}`,
        sender: 'user',
        time: mskTime,
        text: '🔕 Отключить рассылку',
      },
      {
        id: `b-dec-${Date.now()}`,
        sender: 'bot',
        time: mskTime,
        text: '🔕 Автоотправка отключена. Включить её снова можно в «👤 Профиль» наверху или по кнопке «🌅 Рассылка».',
      },
    ]);
  }

  function handleInviteButton(triggerText: string | null = '💌 Инвайт и кнопки') {
    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      ...(triggerText
        ? [{ id: `u-inv-${Date.now()}`, sender: 'user' as const, time: mskTime, text: triggerText }]
        : []),
      {
        id: `b-inv-${Date.now()}`,
        sender: 'bot',
        time: mskTime,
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
      void requestTodayHoroscope(profile.zodiacKey, raw, false, profile.name);
      return;
    }
    if (intent === 'profile' || intent === 'settings') {
      handleProfileButtonInChat(raw);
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
      const mskTime = getMoscowTimeHHMM();
      setMessages((prev) => [
        ...prev,
        { id: `u-s-${Date.now()}`, sender: 'user', time: mskTime, text: raw },
        {
          id: `b-s-${Date.now()}`,
          sender: 'bot',
          time: mskTime,
          text: `✨ Привет, ${profile.name}! Выберите знак зодиака или нажмите «🔮 Мой гороскоп на сегодня»:`,
          showZodiacPicker: true,
          showInviteButtons: true,
        },
      ]);
      return;
    }

    const mskTime = getMoscowTimeHHMM();
    setMessages((prev) => [
      ...prev,
      { id: `u-unk-${Date.now()}`, sender: 'user', time: mskTime, text: raw },
      {
        id: `b-unk-${Date.now()}`,
        sender: 'bot',
        time: mskTime,
        text: 'Напишите «мой гороскоп на сегодня», «праздник» или воспользуйтесь кнопками ниже:',
        showInviteButtons: true,
      },
    ]);
  }

  function handleSelectZodiacFromInline(key: ZodiacKey) {
    onUpdateProfile({ zodiacKey: key });
    const sign = ZODIAC_MAP[key];
    void requestTodayHoroscope(key, `Выбран знак: ${sign.symbol} ${sign.ruName}`, false, profile.name);
  }

  function handleResetChat() {
    setMessages([]);
    void requestTodayHoroscope(profile.zodiacKey, null, false, profile.name);
  }

  const activeSign = ZODIAC_MAP[profile.zodiacKey];
  const mskDateLabel = formatRuDate(getMoscowDateKey());

  return (
    <div className="max-w-3xl mx-auto w-full">
      <section
        aria-label="Гороскоп"
        data-testid="telegram-chat-card"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden flex flex-col h-[calc(100dvh-5.5rem)] sm:h-[calc(100dvh-7rem)] min-h-[380px] max-h-[760px] shadow-xs transition-colors"
      >
        {/* Mini-Chat Header */}
        <div className="px-3 sm:px-4 py-2.5 sm:py-3 bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-white flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {!avatarFailed ? (
              <img
                src={BOT_AVATAR_URL}
                alt="Аватар бота Санта"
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
                Санта · Гороскоп по МСК
              </div>
              <div className="text-xs text-slate-300 truncate">
                {activeSign.symbol} {profile.name} ({activeSign.ruName}) · {mskDateLabel}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleResetChat}
              aria-label="Обновить чат"
              title="Обновить чат"
              className="p-2 text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-md transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() =>
                setMessages((prev) => [
                  ...prev,
                  {
                    id: `start-${Date.now()}`,
                    sender: 'user',
                    time: getMoscowTimeHHMM(),
                    text: '/start',
                  },
                  {
                    id: `start-b-${Date.now()}`,
                    sender: 'bot',
                    time: getMoscowTimeHHMM(),
                    text: `✨ Привет, ${profile.name}! Актуальная дата по МСК: ${mskDateLabel}. Выберите действие:`,
                    showZodiacPicker: true,
                  },
                ])
              }
              className="px-2.5 py-1.5 text-xs font-mono text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap"
            >
              /start
            </button>
          </div>
        </div>

        {/* Chat Messages Area */}
        <div
          ref={chatFeedRef}
          className="relative flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 accent-chat-bg"
          data-testid="telegram-chat-feed"
        >
          {errorMsg && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300"
            >
              {errorMsg}
            </div>
          )}

          {messages.map((msg, idx) => {
            const isLast = idx === messages.length - 1;
            const wrapRef = isLast ? latestMessageRef : undefined;
            if (msg.sender === 'user') {
              return (
                <div key={msg.id} ref={wrapRef} className="flex justify-end">
                  <div className="accent-btn max-w-[82%] rounded-xl rounded-br-sm px-3.5 py-2 text-sm">
                    <p className="whitespace-pre-line">{msg.text}</p>
                    <div className="text-[11px] text-white/80 text-right mt-1 font-mono tabular-nums">
                      {msg.time} МСК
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
                  <article className="max-w-[94%] sm:max-w-[88%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl rounded-bl-sm px-4 py-3.5 text-sm text-slate-800 dark:text-slate-200 space-y-2.5">
                    <div className="text-xs text-amber-700 dark:text-amber-400 font-medium tracking-wide">
                      {formatted.garland}
                    </div>
                    <div>
                      <div className="font-bold text-slate-900 dark:text-slate-100">{formatted.badge}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatted.dateLabel} (МСК) ·{' '}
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
                        📊 Статистика дня (до полуночи по МСК):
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
                      <span className="font-mono tabular-nums shrink-0">{msg.time} МСК</span>
                    </div>

                    <div className="pt-1.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() =>
                          requestTodayHoroscope(profile.zodiacKey, '🔮 Мой гороскоп на сегодня', false, profile.name)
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
                    <div className="text-xs text-slate-500 dark:text-slate-400">{msg.holidayOnly.dateLabel} (МСК)</div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">🎉 {msg.holidayOnly.title}</div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{msg.holidayOnly.summary}</p>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-1">
                      <span>Источник: {msg.holidayOnly.source}</span>
                      <span className="font-mono tabular-nums">{msg.time} МСК</span>
                    </div>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} ref={wrapRef} className="flex justify-start">
                <div className="max-w-[88%] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl rounded-bl-sm px-4 py-3 text-sm text-slate-800 dark:text-slate-200 space-y-2.5">
                  <p className="whitespace-pre-line leading-relaxed">{msg.text}</p>

                  {msg.showOpenProfileButton && (
                    <button
                      type="button"
                      onClick={onOpenProfile}
                      className="accent-btn w-full px-3 py-2 text-xs font-semibold rounded-lg transition-colors"
                    >
                      ✏️ Редактировать профиль и автоотправку
                    </button>
                  )}

                  {msg.showZodiacPicker && (
                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {ZODIAC_LIST.map((sign) => (
                        <button
                          key={sign.key}
                          type="button"
                          onClick={() => handleSelectZodiacFromInline(sign.key)}
                          className={`px-2 py-1.5 text-xs font-medium rounded-md border text-left transition-colors whitespace-nowrap truncate ${
                            profile.zodiacKey === sign.key
                              ? 'accent-soft'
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
                        onClick={handleGrantMailingConsent}
                        className="px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors whitespace-nowrap"
                      >
                        ✅ Согласен получать
                      </button>
                      <button
                        type="button"
                        onClick={handleDeclineMailingConsent}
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
                          requestTodayHoroscope(profile.zodiacKey, 'мой гороскоп на сегодня', false, profile.name)
                        }
                        className="accent-soft sm:col-span-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap"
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
                    {msg.time} МСК
                  </div>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div ref={latestMessageRef} className="flex justify-start">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                Загружаем гороскоп на сегодня по МСК...
              </div>
            </div>
          )}
        </div>

        {/* Mini-Chat Input + Quick Buttons */}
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
              placeholder="Напишите: мой гороскоп на сегодня, праздник или /invite"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-400/30"
            />
            <button
              type="submit"
              disabled={!chatInput.trim() || isLoading}
              aria-label="Отправить сообщение боту"
              className="accent-btn inline-flex items-center justify-center px-3 py-2 disabled:opacity-50 rounded-lg transition-colors shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          <button
            type="button"
            disabled={isLoading}
            onClick={() =>
              requestTodayHoroscope(profile.zodiacKey, '🔮 Мой гороскоп на сегодня', false, profile.name)
            }
            className="accent-btn w-full py-2.5 px-4 rounded-lg text-sm font-semibold transition-colors shadow-2xs disabled:opacity-60 whitespace-nowrap"
          >
            🔮 Мой гороскоп на сегодня
          </button>

          <div
            data-testid="chat-quick-actions"
            className="flex overflow-x-auto no-scrollbar gap-2 snap-x sm:grid sm:grid-cols-4"
          >
            <button
              type="button"
              onClick={onOpenProfile}
              className="shrink-0 snap-start min-w-[112px] sm:min-w-0 py-2 px-3 sm:px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              👤 Профиль
            </button>
            <button
              type="button"
              onClick={() => handleMailingConsentPromptInChat('🌅 Утренняя рассылка')}
              className="shrink-0 snap-start min-w-[116px] sm:min-w-0 py-2 px-3 sm:px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              🌅 Рассылка
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={handleHolidayButton}
              className="shrink-0 snap-start min-w-[132px] sm:min-w-0 py-2 px-3 sm:px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors disabled:opacity-60 whitespace-nowrap truncate"
            >
              🎉 Праздник дня
            </button>
            <button
              type="button"
              onClick={() => handleInviteButton('💌 Инвайт и кнопки')}
              className="shrink-0 snap-start min-w-[106px] sm:min-w-0 py-2 px-3 sm:px-2.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap truncate"
            >
              💌 Инвайт
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
