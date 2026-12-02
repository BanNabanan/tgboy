import React from 'react';
import { Download } from 'lucide-react';

export const SetupGuideView: React.FC = () => {
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 md:p-8 max-w-4xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Запуск Python-бота у себя на сервере</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Потребуется Python 3.11+ и токен от официального бота @BotFather в Telegram.
          </p>
        </div>
        <a
          href="/api/download-zip"
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          Скачать архив astro_horoscope_bot.zip
        </a>
      </div>

      <ol className="space-y-6 text-sm text-slate-700 dark:text-slate-300">
        <li className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-100">01. Создайте бота в Telegram</div>
          <p className="leading-relaxed">
            Откройте <span className="font-mono text-slate-900 dark:text-slate-100">@BotFather</span> в Telegram,
            отправьте команду <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">/newbot</code>,
            задайте имя и username, после чего скопируйте выданный HTTP API Token.
          </p>
        </li>

        <li className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-100">02. Распакуйте проект и установите зависимости</div>
          <pre className="bg-slate-950 border border-slate-800 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`unzip astro_horoscope_bot.zip -d astro_horoscope_bot
cd astro_horoscope_bot
python3 -m venv venv
source venv/bin/activate   # Для Windows: venv\\Scripts\\activate
pip install -r requirements.txt`}
          </pre>
        </li>

        <li className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-100">03. Укажите токен и канал для авто-бэкапа becap2.db</div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Никогда не записывайте токен прямо в Python-код или GitHub — передавайте его через <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">BOT_TOKEN</code>.
            Чтобы база автоматически сохранялась файлом <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">becap2.db</code> в ваш Telegram-канал (ТГК), добавьте бота администратором канала и укажите <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">BACKUP_CHAT_ID</code>.
          </p>
          <pre className="bg-slate-950 border border-slate-800 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`cp .env.example .env
# В локальном .env (или в Environment Variables на Render.com):
BOT_TOKEN=ВАШ_ТОКЕН_ОТ_BOTFATHER
BACKUP_CHAT_ID=-1001234567890
BACKUP_FILENAME=becap2.db
DEFAULT_NOTIFY_TIME=08:00
DEFAULT_TZ_OFFSET=3`}
          </pre>
        </li>

        <li className="space-y-2">
          <div className="font-semibold text-slate-900 dark:text-slate-100">04. Запустите бота локально или на Render.com</div>
          <pre className="bg-slate-950 border border-slate-800 text-slate-100 rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`# Локально:
python bot.py

# На Render.com (Start Command с затычкой каждые 4 минуты):
python keep_alive.py & python bot.py`}
          </pre>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            После запуска откройте <span className="font-mono text-slate-700 dark:text-slate-300">@my_super_santa26_bot</span> в Telegram,
            нажмите <code>/start</code>, выберите знак зодиака и проверьте кнопку «🔮 Мой гороскоп на сегодня».
          </p>
        </li>
      </ol>
    </div>
  );
};
