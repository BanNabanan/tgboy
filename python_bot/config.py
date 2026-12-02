import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()

BOT_TOKEN: str = os.getenv("BOT_TOKEN", "")
DB_PATH: str = os.getenv("DB_PATH", "horoscope_bot.db")
DEFAULT_NOTIFY_TIME: str = os.getenv("DEFAULT_NOTIFY_TIME", "08:00")
DEFAULT_TZ_OFFSET: int = int(os.getenv("DEFAULT_TZ_OFFSET", "3"))  # МСК UTC+3
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")

# Настройки авто-бэкапа базы данных в Telegram-канал (ТГК)
RAW_BACKUP_CHAT_ID: str = os.getenv("BACKUP_CHAT_ID", "").strip()
if RAW_BACKUP_CHAT_ID.lstrip("-").isdigit():
    BACKUP_CHAT_ID: int | str | None = int(RAW_BACKUP_CHAT_ID)
else:
    BACKUP_CHAT_ID = RAW_BACKUP_CHAT_ID or None

BACKUP_FILENAME: str = os.getenv("BACKUP_FILENAME", "becap2.db").strip() or "becap2.db"
RAW_ADMIN_ID: str = os.getenv("ADMIN_ID", "").strip()
ADMIN_ID: int | None = int(RAW_ADMIN_ID) if RAW_ADMIN_ID.isdigit() else None


@dataclass(frozen=True)
class ZodiacInfo:
    key: str
    ru_name: str
    symbol: str
    element: str
    date_range: str


ZODIAC_SIGNS: dict[str, ZodiacInfo] = {
    "aries": ZodiacInfo("aries", "Овен", "♈", "Огонь", "21 мар — 19 апр"),
    "taurus": ZodiacInfo("taurus", "Телец", "♉", "Земля", "20 апр — 20 май"),
    "gemini": ZodiacInfo("gemini", "Близнецы", "♊", "Воздух", "21 май — 20 июн"),
    "cancer": ZodiacInfo("cancer", "Рак", "♋", "Вода", "21 июн — 22 июл"),
    "leo": ZodiacInfo("leo", "Лев", "♌", "Огонь", "23 июл — 22 авг"),
    "virgo": ZodiacInfo("virgo", "Дева", "♍", "Земля", "23 авг — 22 сен"),
    "libra": ZodiacInfo("libra", "Весы", "♎", "Воздух", "23 сен — 22 окт"),
    "scorpio": ZodiacInfo("scorpio", "Скорпион", "♏", "Вода", "23 окт — 21 ноя"),
    "sagittarius": ZodiacInfo("sagittarius", "Стрелец", "♐", "Огонь", "22 ноя — 21 дек"),
    "capricorn": ZodiacInfo("capricorn", "Козерог", "♑", "Земля", "22 дек — 19 янв"),
    "aquarius": ZodiacInfo("aquarius", "Водолей", "♒", "Воздух", "20 янв — 18 фев"),
    "pisces": ZodiacInfo("pisces", "Рыбы", "♓", "Вода", "19 фев — 20 мар"),
}

FESTIVE_THEMES: dict[str, dict[str, str]] = {
    "winter": {
        "garland": "❄️✨🎄✨❄️✨🎄✨❄️",
        "badge": "❄️ Зимнее торжество звёзд",
        "wish": "Пусть этот зимний день подарит тепло в сердце, яркие идеи и праздничное настроение!",
    },
    "spring": {
        "garland": "🌸✨🌿✨🌷✨🌿✨🌸",
        "badge": "🌸 Весеннее обновление дня",
        "wish": "Пусть день расцветает добрыми встречами, лёгкостью и вдохновением!",
    },
    "summer": {
        "garland": "☀️✨🌻✨🌊✨🌻✨☀️",
        "badge": "☀️ Солнечный праздник дня",
        "wish": "Пусть солнечная энергия зарядит вас уверенностью и принесёт яркие победы!",
    },
    "autumn": {
        "garland": "🍁✨🍂✨🕯️✨🍂✨🍁",
        "badge": "🍂 Уютный праздник осени",
        "wish": "Пусть этот день принесёт богатые плоды ваших усилий и гармонию!",
    },
    "celebration": {
        "garland": "🎉✨🌟✨🎊✨🌟✨🎉",
        "badge": "🎉 Праздничный астрологический выпуск",
        "wish": "Отмечайте этот день с улыбкой — звёзды сегодня на вашей стороне!",
    },
}

LUCKY_COLORS_BY_ELEMENT: dict[str, list[str]] = {
    "Огонь": ["Рубиновый", "Золотой", "Янтарный", "Коралловый", "Терракотовый"],
    "Земля": ["Изумрудный", "Оливковый", "Графитовый", "Песочный", "Малахитовый"],
    "Воздух": ["Сапфировый", "Лазурный", "Серебристый", "Жемчужный", "Небесный"],
    "Вода": ["Бирюзовый", "Аметистовый", "Морской волны", "Лунно-белый", "Индиго"],
}
