import json
from dataclasses import dataclass
from typing import Callable, Optional
import aiosqlite
from config import DB_PATH, DEFAULT_NOTIFY_TIME, DEFAULT_TZ_OFFSET

_db_change_hooks: list[Callable[[], None]] = []


def register_db_change_hook(callback: Callable[[], None]) -> None:
    if callback not in _db_change_hooks:
        _db_change_hooks.append(callback)


def _notify_db_changed() -> None:
    for callback in _db_change_hooks:
        callback()


def open_db() -> aiosqlite.Connection:
    """Открывает соединение с SQLite с защитой от блокировок."""
    return aiosqlite.connect(DB_PATH, timeout=30.0)


@dataclass
class UserProfile:
    user_id: int
    first_name: str
    username: Optional[str]
    zodiac_sign: Optional[str]
    target_date: Optional[str]
    notify_time: str
    tz_offset: int
    is_active: bool
    last_sent_date: Optional[str]


@dataclass
class DailyHoroscopeRecord:
    date_str: str
    zodiac_sign: str
    holiday_title: str
    holiday_summary: str
    holiday_source: str
    horoscope_text: str
    horoscope_source: str
    theme_key: str
    energy_pct: int
    love_score: float
    career_score: float
    health_score: float
    luck_pct: int
    lucky_number: int
    lucky_color: str
    lucky_hours: str
    compatible_sign: str


async def init_db() -> None:
    async with open_db() as db:
        await db.execute("PRAGMA journal_mode=WAL;")
        await db.execute("PRAGMA synchronous=NORMAL;")
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                user_id INTEGER PRIMARY KEY,
                first_name TEXT NOT NULL,
                username TEXT,
                zodiac_sign TEXT,
                target_date TEXT,
                notify_time TEXT NOT NULL DEFAULT '08:00',
                tz_offset INTEGER NOT NULL DEFAULT 3,
                is_active INTEGER NOT NULL DEFAULT 1,
                last_sent_date TEXT,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        async with db.execute("PRAGMA table_info(users)") as cur:
            user_cols = {row[1] for row in await cur.fetchall()}
        if "target_date" not in user_cols:
            await db.execute("ALTER TABLE users ADD COLUMN target_date TEXT")
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS daily_holidays (
                date_str TEXT PRIMARY KEY,
                holiday_title TEXT NOT NULL,
                holiday_summary TEXT NOT NULL,
                holiday_source TEXT NOT NULL,
                theme_key TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        await db.execute(
            """
            CREATE TABLE IF NOT EXISTS daily_horoscope_cache (
                date_str TEXT NOT NULL,
                zodiac_sign TEXT NOT NULL,
                holiday_title TEXT NOT NULL,
                holiday_summary TEXT NOT NULL,
                holiday_source TEXT NOT NULL,
                horoscope_text TEXT NOT NULL,
                horoscope_source TEXT NOT NULL,
                theme_key TEXT NOT NULL,
                stats_json TEXT NOT NULL,
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (date_str, zodiac_sign)
            )
            """
        )
        await db.commit()


async def upsert_user(
    user_id: int,
    first_name: str,
    username: Optional[str],
    zodiac_sign: Optional[str] = None,
) -> UserProfile:
    async with open_db() as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM users WHERE user_id = ?", (user_id,))
        row = await cur.fetchone()
        if row is None:
            await db.execute(
                """
                INSERT INTO users (user_id, first_name, username, zodiac_sign, notify_time, tz_offset, is_active)
                VALUES (?, ?, ?, ?, ?, ?, 1)
                """,
                (user_id, first_name, username, zodiac_sign, DEFAULT_NOTIFY_TIME, DEFAULT_TZ_OFFSET),
            )
        else:
            await db.execute(
                """
                UPDATE users
                SET first_name = ?, username = ?, zodiac_sign = COALESCE(?, zodiac_sign)
                WHERE user_id = ?
                """,
                (first_name, username, zodiac_sign, user_id),
            )
        await db.commit()
    _notify_db_changed()
    return await get_user(user_id)  # type: ignore[return-value]


async def get_user(user_id: int) -> Optional[UserProfile]:
    async with open_db() as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM users WHERE user_id = ?", (user_id,))
        row = await cur.fetchone()
        if row is None:
            return None
        return UserProfile(
            user_id=row["user_id"],
            first_name=row["first_name"],
            username=row["username"],
            zodiac_sign=row["zodiac_sign"],
            target_date=row["target_date"],
            notify_time=row["notify_time"],
            tz_offset=row["tz_offset"],
            is_active=bool(row["is_active"]),
            last_sent_date=row["last_sent_date"],
        )


async def update_user_field(user_id: int, **fields: object) -> None:
    allowed = {"zodiac_sign", "target_date", "notify_time", "tz_offset", "is_active", "last_sent_date", "first_name"}
    updates = {k: v for k, v in fields.items() if k in allowed}
    if not updates:
        return
    assignments = ", ".join(f"{k} = ?" for k in updates.keys())
    values = list(updates.values()) + [user_id]
    async with open_db() as db:
        await db.execute(f"UPDATE users SET {assignments} WHERE user_id = ?", values)
        await db.commit()
    _notify_db_changed()


async def get_active_subscribers() -> list[UserProfile]:
    async with open_db() as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute(
            "SELECT * FROM users WHERE is_active = 1 AND zodiac_sign IS NOT NULL"
        )
        rows = await cur.fetchall()
        return [
            UserProfile(
                user_id=r["user_id"],
                first_name=r["first_name"],
                username=r["username"],
                zodiac_sign=r["zodiac_sign"],
                target_date=r["target_date"],
                notify_time=r["notify_time"],
                tz_offset=r["tz_offset"],
                is_active=bool(r["is_active"]),
                last_sent_date=r["last_sent_date"],
            )
            for r in rows
        ]


async def get_cached_holiday(date_str: str) -> Optional[dict[str, str]]:
    async with open_db() as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM daily_holidays WHERE date_str = ?", (date_str,))
        row = await cur.fetchone()
        if row is None:
            return None
        return {
            "holiday_title": row["holiday_title"],
            "holiday_summary": row["holiday_summary"],
            "holiday_source": row["holiday_source"],
            "theme_key": row["theme_key"],
        }


async def save_cached_holiday(
    date_str: str,
    holiday_title: str,
    holiday_summary: str,
    holiday_source: str,
    theme_key: str,
) -> None:
    async with open_db() as db:
        await db.execute(
            """
            INSERT OR REPLACE INTO daily_holidays
            (date_str, holiday_title, holiday_summary, holiday_source, theme_key)
            VALUES (?, ?, ?, ?, ?)
            """,
            (date_str, holiday_title, holiday_summary, holiday_source, theme_key),
        )
        await db.commit()
    _notify_db_changed()


async def get_cached_horoscope(date_str: str, zodiac_sign: str) -> Optional[DailyHoroscopeRecord]:
    async with open_db() as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute(
            "SELECT * FROM daily_horoscope_cache WHERE date_str = ? AND zodiac_sign = ?",
            (date_str, zodiac_sign),
        )
        row = await cur.fetchone()
        if row is None:
            return None
        stats = json.loads(row["stats_json"])
        return DailyHoroscopeRecord(
            date_str=row["date_str"],
            zodiac_sign=row["zodiac_sign"],
            holiday_title=row["holiday_title"],
            holiday_summary=row["holiday_summary"],
            holiday_source=row["holiday_source"],
            horoscope_text=row["horoscope_text"],
            horoscope_source=row["horoscope_source"],
            theme_key=row["theme_key"],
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


async def save_cached_horoscope(record: DailyHoroscopeRecord) -> None:
    stats_json = json.dumps(
        {
            "energy_pct": record.energy_pct,
            "love_score": record.love_score,
            "career_score": record.career_score,
            "health_score": record.health_score,
            "luck_pct": record.luck_pct,
            "lucky_number": record.lucky_number,
            "lucky_color": record.lucky_color,
            "lucky_hours": record.lucky_hours,
            "compatible_sign": record.compatible_sign,
        },
        ensure_ascii=False,
    )
    async with open_db() as db:
        await db.execute(
            """
            INSERT OR REPLACE INTO daily_horoscope_cache
            (date_str, zodiac_sign, holiday_title, holiday_summary, holiday_source,
             horoscope_text, horoscope_source, theme_key, stats_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                record.date_str,
                record.zodiac_sign,
                record.holiday_title,
                record.holiday_summary,
                record.holiday_source,
                record.horoscope_text,
                record.horoscope_source,
                record.theme_key,
                stats_json,
            ),
        )
        await db.commit()
    _notify_db_changed()
