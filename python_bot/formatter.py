import datetime as dt
import html
from config import FESTIVE_THEMES, ZODIAC_SIGNS
from database import DailyHoroscopeRecord, UserProfile

RU_MONTHS = {
    1: "января", 2: "февраля", 3: "марта", 4: "апреля",
    5: "мая", 6: "июня", 7: "июля", 8: "августа",
    9: "сентября", 10: "октября", 11: "ноября", 12: "декабря",
}

RU_WEEKDAYS = {
    0: "понедельник", 1: "вторник", 2: "среда", 3: "четверг",
    4: "пятница", 5: "суббота", 6: "воскресенье",
}


def format_ru_date(date_str: str) -> str:
    d = dt.date.fromisoformat(date_str)
    return f"{d.day} {RU_MONTHS[d.month]} {d.year}, {RU_WEEKDAYS[d.weekday()]}"


def render_progress_bar(pct: int, width: int = 10) -> str:
    filled = round((pct / 100) * width)
    return "█" * filled + "░" * (width - filled)


def render_stars(score: float) -> str:
    full = int(round(score))
    return "★" * full + "☆" * (5 - full)


def build_festive_horoscope_message(
    user: UserProfile,
    record: DailyHoroscopeRecord,
    is_auto_morning: bool = False,
) -> str:
    zodiac = ZODIAC_SIGNS[record.zodiac_sign]
    theme = FESTIVE_THEMES.get(record.theme_key, FESTIVE_THEMES["celebration"])
    date_label = format_ru_date(record.date_str)

    safe_name = html.escape(user.first_name or "Друг")
    safe_holiday = html.escape(record.holiday_title)
    safe_holiday_summary = html.escape(record.holiday_summary)
    safe_horoscope = html.escape(record.horoscope_text)

    greeting = (
        f"🌅 <b>Доброе утро, {safe_name}!</b> Ваш утренний выпуск уже здесь."
        if is_auto_morning
        else f"✨ <b>{safe_name}, ваш индивидуальный гороскоп на сегодня!</b>"
    )

    lines = [
        f"{theme['garland']}",
        f"<b>{theme['badge']}</b>",
        f"📅 <i>{date_label}</i>",
        "",
        greeting,
        f"Знак: <b>{zodiac.symbol} {zodiac.ru_name}</b> · Стихия: <i>{zodiac.element}</i>",
        "",
        f"🎉 <b>Сегодня отмечают:</b> {safe_holiday}",
        f"<i>{safe_holiday_summary}</i>",
        "",
        "🔮 <b>Прогноз дня:</b>",
        f"<blockquote>{safe_horoscope}</blockquote>",
        "",
        "📊 <b>Статистика дня (статична до полуночи):</b>",
        f"⚡ Энергия:  <code>{render_progress_bar(record.energy_pct)} {record.energy_pct}%</code>",
        f"🍀 Удача:    <code>{render_progress_bar(record.luck_pct)} {record.luck_pct}%</code>",
        f"❤️ Любовь:   {render_stars(record.love_score)} ({record.love_score}/5)",
        f"💼 Карьера:  {render_stars(record.career_score)} ({record.career_score}/5)",
        f"🌿 Тонус:    {render_stars(record.health_score)} ({record.health_score}/5)",
        "",
        f"🔢 Число: <b>{record.lucky_number}</b> · 🎨 Цвет: <b>{record.lucky_color}</b>",
        f"⏰ Удачные часы: <b>{record.lucky_hours}</b> · 💞 Пара дня: <b>{record.compatible_sign}</b>",
        "",
        f"💫 <i>{theme['wish']}</i>",
        f"🌐 <i>Источники: {html.escape(record.holiday_source)} · {html.escape(record.horoscope_source)}</i>",
        f"{theme['garland']}",
    ]
    return "\n".join(lines)[:4096]
