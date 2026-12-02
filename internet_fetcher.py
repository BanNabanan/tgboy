import datetime as dt
import hashlib
import xml.etree.ElementTree as ET
from typing import Optional
import aiohttp
from bs4 import BeautifulSoup

from config import LUCKY_COLORS_BY_ELEMENT, ZODIAC_SIGNS
from database import (
    DailyHoroscopeRecord,
    get_cached_holiday,
    get_cached_horoscope,
    save_cached_holiday,
    save_cached_horoscope,
)

USER_AGENT = "AstroFestiveTelegramBot/1.0 (+https://t.me)"


def _season_theme_for_date(target_date: dt.date) -> str:
    month = target_date.month
    if month in (12, 1, 2):
        return "winter"
    if month in (3, 4, 5):
        return "spring"
    if month in (6, 7, 8):
        return "summer"
    return "autumn"


def _deterministic_stats(date_str: str, zodiac_key: str) -> dict:
    """
    Генерирует стабильную суточную статистику (одинаковую весь день для знака,
    но новую каждое утро).
    """
    seed_bytes = hashlib.sha256(f"{date_str}:{zodiac_key}".encode("utf-8")).digest()
    zodiac = ZODIAC_SIGNS[zodiac_key]
    colors = LUCKY_COLORS_BY_ELEMENT[zodiac.element]
    all_keys = [k for k in ZODIAC_SIGNS.keys() if k != zodiac_key]

    energy_pct = 58 + (seed_bytes[0] % 41)  # 58..98%
    love_score = round(3.2 + (seed_bytes[1] % 19) * 0.1, 1)  # 3.2..5.0
    career_score = round(3.1 + (seed_bytes[2] % 20) * 0.1, 1)  # 3.1..5.0
    health_score = round(3.3 + (seed_bytes[3] % 18) * 0.1, 1)  # 3.3..5.0
    luck_pct = 62 + (seed_bytes[4] % 37)  # 62..98%
    lucky_number = 1 + (seed_bytes[5] % 33)
    lucky_color = colors[seed_bytes[6] % len(colors)]
    start_hour = 9 + (seed_bytes[7] % 10)  # 09..18
    lucky_hours = f"{start_hour:02d}:00–{start_hour + 2:02d}:00"
    compatible_key = all_keys[seed_bytes[8] % len(all_keys)]
    compatible_sign = f"{ZODIAC_SIGNS[compatible_key].symbol} {ZODIAC_SIGNS[compatible_key].ru_name}"

    return {
        "energy_pct": energy_pct,
        "love_score": min(love_score, 5.0),
        "career_score": min(career_score, 5.0),
        "health_score": min(health_score, 5.0),
        "luck_pct": luck_pct,
        "lucky_number": lucky_number,
        "lucky_color": lucky_color,
        "lucky_hours": lucky_hours,
        "compatible_sign": compatible_sign,
    }


async def fetch_today_holiday(target_date: dt.date) -> dict[str, str]:
    """
    Получает актуальный праздник или памятную дату на сегодня из Интернета
    (Wikipedia REST API + резерв Calend.ru RSS) и кэширует на весь день.
    """
    date_str = target_date.isoformat()
    cached = await get_cached_holiday(date_str)
    if cached:
        return cached

    theme_key = _season_theme_for_date(target_date)
    headers = {"User-Agent": USER_AGENT, "Accept": "application/json"}

    # 1. Источник: Wikipedia REST API (Праздники и памятные даты дня)
    wiki_url = (
        f"https://ru.wikipedia.org/api/rest_v1/feed/onthisday/holidays/"
        f"{target_date.month:02d}/{target_date.day:02d}"
    )
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
            async with session.get(wiki_url, headers=headers) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    holidays = data.get("holidays") or []
                    if holidays:
                        first = holidays[0]
                        title = first.get("text", "").strip()
                        pages = first.get("pages") or []
                        extract = ""
                        if pages:
                            extract = (pages[0].get("extract") or "").strip()
                        if title:
                            if extract:
                                if len(extract) <= 200:
                                    summary = extract
                                else:
                                    cut = extract[:200]
                                    last_space = cut.rfind(" ")
                                    trimmed = cut[:last_space] if last_space > 120 else cut
                                    summary = trimmed.rstrip(".,;: ") + "…"
                            else:
                                summary = "Отличный повод добавить в сегодняшний день немного праздника и вдохновения."
                            result = {
                                "holiday_title": title,
                                "holiday_summary": summary,
                                "holiday_source": "ru.wikipedia.org",
                                "theme_key": "celebration",
                            }
                            await save_cached_holiday(date_str, **result)
                            return result
    except Exception:
        pass

    # 2. Резервный интернет-источник: RSS лента праздников Calend.ru
    rss_url = "https://www.calend.ru/img/export/today-holidays.rss"
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
            async with session.get(rss_url, headers={"User-Agent": USER_AGENT}) as resp:
                if resp.status == 200:
                    xml_text = await resp.text()
                    root = ET.fromstring(xml_text)
                    item = root.find("./channel/item")
                    if item is not None:
                        title_el = item.find("title")
                        desc_el = item.find("description")
                        if title_el is not None and title_el.text:
                            raw_desc = BeautifulSoup(desc_el.text or "", "html.parser").get_text(" ", strip=True)
                            result = {
                                "holiday_title": title_el.text.strip(),
                                "holiday_summary": (raw_desc[:220] + "...") if len(raw_desc) > 220 else (
                                    raw_desc or "Праздничная дата из открытого интернет-календаря."
                                ),
                                "holiday_source": "calend.ru",
                                "theme_key": "celebration",
                            }
                            await save_cached_holiday(date_str, **result)
                            return result
    except Exception:
        pass

    # 3. Запасной расчёт (если внешние сайты временно недоступны)
    fallback = {
        "holiday_title": f"День обновления и звёздного баланса ({target_date.strftime('%d.%m')})",
        "holiday_summary": "Сегодня особенно благоприятно подводить итоги, радовать близких вниманием и планировать смелые шаги.",
        "holiday_source": "Астрологический календарь",
        "theme_key": theme_key,
    }
    await save_cached_holiday(date_str, **fallback)
    return fallback


async def fetch_horoscope_text_from_web(zodiac_key: str) -> tuple[str, str]:
    """
    Загружает свежий дневной гороскоп из открытой XML-ленты Ignio.com.
    """
    url = "https://ignio.com/r/export/utf/xml/daily/com.xml"
    try:
        async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
            async with session.get(url, headers={"User-Agent": USER_AGENT}) as resp:
                if resp.status == 200:
                    xml_data = await resp.text()
                    root = ET.fromstring(xml_data)
                    sign_node = root.find(zodiac_key)
                    if sign_node is not None:
                        today_node = sign_node.find("today")
                        if today_node is not None and today_node.text:
                            clean_text = " ".join(today_node.text.strip().split())
                            return clean_text, "ignio.com (ежедневная лента)"
    except Exception:
        pass

    zodiac = ZODIAC_SIGNS[zodiac_key]
    fallback_text = (
        f"Для знака {zodiac.ru_name} сегодняшний день принесёт гармоничное сочетание "
        f"внутренней уверенности и неожиданных возможностей. Сфокусируйтесь на главном "
        f"приоритете в первой половине дня, а вечер посвятите общению и тёплому отдыху."
    )
    return fallback_text, "Локальный астро-резерв"


async def get_or_create_daily_horoscope(
    zodiac_key: str,
    target_date: Optional[dt.date] = None,
) -> tuple[DailyHoroscopeRecord, bool]:
    """
    Возвращает статичный на текущие сутки гороскоп для знака.
    Первый запрос за день берёт данные из Интернета и сохраняет в SQLite;
    все повторные нажатия «Мой гороскоп на сегодня» отдают кэш без изменений.
    Возвращает (DailyHoroscopeRecord, from_cache).
    """
    if target_date is None:
        target_date = dt.date.today()

    date_str = target_date.isoformat()
    cached = await get_cached_horoscope(date_str, zodiac_key)
    if cached is not None:
        return cached, True

    holiday = await fetch_today_holiday(target_date)
    horoscope_text, horoscope_source = await fetch_horoscope_text_from_web(zodiac_key)
    stats = _deterministic_stats(date_str, zodiac_key)

    record = DailyHoroscopeRecord(
        date_str=date_str,
        zodiac_sign=zodiac_key,
        holiday_title=holiday["holiday_title"],
        holiday_summary=holiday["holiday_summary"],
        holiday_source=holiday["holiday_source"],
        horoscope_text=horoscope_text,
        horoscope_source=horoscope_source,
        theme_key=holiday["theme_key"],
        energy_pct=stats["energy_pct"],
        love_score=stats["love_score"],
        career_score=stats["career_score"],
        health_score=stats["health_score"],
        luck_pct=stats["luck_pct"],
        lucky_number=stats["lucky_number"],
        lucky_color=stats["lucky_color"],
        lucky_hours=stats["lucky_hours"],
        compatible_sign=stats["compatible_sign"],
    )
    await save_cached_horoscope(record)
    return record, False
