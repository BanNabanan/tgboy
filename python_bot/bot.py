import asyncio
import datetime as dt
import logging
import re

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import CommandStart
from aiogram.types import (
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    Message,
    ReplyKeyboardMarkup,
)
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from config import 9194771069:AAH29ictycBEGNc3hwyIj19DcvLawuCeR1o, ZODIAC_SIGNS
from database import (
    get_active_subscribers,
    get_user,
    init_db,
    update_user_field,
    upsert_user,
)
from formatter import build_festive_horoscope_message
from internet_fetcher import fetch_today_holiday, get_or_create_daily_horoscope

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

router = Router()

BTN_TODAY_HOROSCOPE = "🔮 Мой гороскоп на сегодня"
BTN_HOLIDAY_TODAY = "🎉 Праздник дня"
BTN_SETTINGS = "⚙️ Настройки"


def main_reply_keyboard() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_TODAY_HOROSCOPE)],
            [KeyboardButton(text=BTN_HOLIDAY_TODAY), KeyboardButton(text=BTN_SETTINGS)],
        ],
        resize_keyboard=True,
        is_persistent=True,
    )


def zodiac_inline_keyboard() -> InlineKeyboardMarkup:
    buttons = []
    row = []
    for key, info in ZODIAC_SIGNS.items():
        row.append(
            InlineKeyboardButton(
                text=f"{info.symbol} {info.ru_name}",
                callback_data=f"set_sign:{key}",
            )
        )
        if len(row) == 3:
            buttons.append(row)
            row = []
    if row:
        buttons.append(row)
    return InlineKeyboardMarkup(inline_keyboard=buttons)


def settings_inline_keyboard(is_active: bool) -> InlineKeyboardMarkup:
    toggle_text = "🔕 Выключить авто-рассылку" if is_active else "🔔 Включить авто-рассылку"
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [InlineKeyboardButton(text="♈ Сменить знак зодиака", callback_data="menu:choose_sign")],
            [
                InlineKeyboardButton(text="⏰ 07:00", callback_data="set_time:07:00"),
                InlineKeyboardButton(text="⏰ 08:00", callback_data="set_time:08:00"),
                InlineKeyboardButton(text="⏰ 09:00", callback_data="set_time:09:00"),
                InlineKeyboardButton(text="⏰ 10:00", callback_data="set_time:10:00"),
            ],
            [InlineKeyboardButton(text=toggle_text, callback_data="toggle:auto")],
        ]
    )


def user_local_now(tz_offset: int) -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=tz_offset)


@router.message(CommandStart())
async def cmd_start(message: Message) -> None:
    if not message.from_user:
        return
    user = await upsert_user(
        user_id=message.from_user.id,
        first_name=message.from_user.first_name or "Друг",
        username=message.from_user.username,
    )
    await message.answer(
        f"✨ <b>Добро пожаловать, {user.first_name}!</b>\n\n"
        "Я буду ежедневно в праздничном оформлении присылать ваш индивидуальный гороскоп "
        "с реальными праздниками дня и статистикой удачи из Интернета.\n\n"
        "В любой момент в течение дня вы можете нажать кнопку "
        "<b>«🔮 Мой гороскоп на сегодня»</b> — прогноз на текущие сутки остаётся "
        "статичным и актуальным до полуночи.\n\n"
        "👇 <b>Выберите ваш знак зодиака:</b>",
        reply_markup=zodiac_inline_keyboard(),
    )
    await message.answer(
        "Нижняя панель быстрого доступа активирована:",
        reply_markup=main_reply_keyboard(),
    )


@router.callback_query(F.data.startswith("set_sign:"))
async def cb_set_sign(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.data:
        return
    sign_key = callback.data.split(":", 1)[1]
    if sign_key not in ZODIAC_SIGNS:
        await callback.answer("Неизвестный знак", show_alert=True)
        return

    await upsert_user(
        user_id=callback.from_user.id,
        first_name=callback.from_user.first_name or "Друг",
        username=callback.from_user.username,
        zodiac_sign=sign_key,
    )
    user = await get_user(callback.from_user.id)
    zodiac = ZODIAC_SIGNS[sign_key]
    await callback.answer(f"Выбран знак {zodiac.ru_name}!")

    if callback.message and user:
        local_today = user_local_now(user.tz_offset).date()
        record, _ = await get_or_create_daily_horoscope(sign_key, local_today)
        text = build_festive_horoscope_message(user, record, is_auto_morning=False)
        await callback.message.answer(
            f"✅ Отлично! Знак <b>{zodiac.symbol} {zodiac.ru_name}</b> сохранён.\n"
            f"Ежедневная рассылка настроена на <b>{user.notify_time}</b> (UTC+{user.tz_offset}).",
            reply_markup=main_reply_keyboard(),
        )
        await callback.message.answer(text)


@router.message(F.text.lower().contains("гороскоп на сегодня"))
async def handle_my_horoscope_today(message: Message) -> None:
    if not message.from_user:
        return
    user = await get_user(message.from_user.id)
    if not user:
        user = await upsert_user(
            user_id=message.from_user.id,
            first_name=message.from_user.first_name or "Друг",
            username=message.from_user.username,
        )
    if not user.zodiac_sign:
        await message.answer(
            "Сначала выберите ваш знак зодиака, чтобы я подготовил индивидуальный гороскоп:",
            reply_markup=zodiac_inline_keyboard(),
        )
        return

    local_today = user_local_now(user.tz_offset).date()
    record, _ = await get_or_create_daily_horoscope(user.zodiac_sign, local_today)
    text = build_festive_horoscope_message(user, record, is_auto_morning=False)
    await message.answer(text, reply_markup=main_reply_keyboard())


@router.message(F.text == BTN_HOLIDAY_TODAY)
async def handle_holiday_today(message: Message) -> None:
    if not message.from_user:
        return
    user = await get_user(message.from_user.id)
    tz = user.tz_offset if user else 3
    today = user_local_now(tz).date()
    holiday = await fetch_today_holiday(today)
    await message.answer(
        f"🎊 <b>Праздник сегодня ({today.strftime('%d.%m.%Y')}):</b>\n\n"
        f"🎉 <b>{holiday['holiday_title']}</b>\n"
        f"{holiday['holiday_summary']}\n\n"
        f"🌐 <i>Источник: {holiday['holiday_source']}</i>",
        reply_markup=main_reply_keyboard(),
    )


@router.message(F.text == BTN_SETTINGS)
async def handle_settings(message: Message) -> None:
    if not message.from_user:
        return
    user = await get_user(message.from_user.id)
    if not user:
        await cmd_start(message)
        return
    sign_label = (
        f"{ZODIAC_SIGNS[user.zodiac_sign].symbol} {ZODIAC_SIGNS[user.zodiac_sign].ru_name}"
        if user.zodiac_sign
        else "не выбран"
    )
    status_label = "включена" if user.is_active else "на паузе"
    await message.answer(
        "⚙️ <b>Настройки индивидуального гороскопа</b>\n\n"
        f"• Знак: <b>{sign_label}</b>\n"
        f"• Время рассылки: <b>{user.notify_time}</b> (UTC+{user.tz_offset})\n"
        f"• Авто-отправка: <b>{status_label}</b>\n\n"
        "💡 Вы также можете написать время вручную в формате <code>08:30</code>.",
        reply_markup=settings_inline_keyboard(user.is_active),
    )


@router.callback_query(F.data == "menu:choose_sign")
async def cb_choose_sign(callback: CallbackQuery) -> None:
    if callback.message:
        await callback.message.answer(
            "Выберите ваш знак зодиака:",
            reply_markup=zodiac_inline_keyboard(),
        )
    await callback.answer()


@router.callback_query(F.data.startswith("set_time:"))
async def cb_set_time(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.data:
        return
    new_time = callback.data.split(":", 1)[1]
    await update_user_field(callback.from_user.id, notify_time=new_time)
    await callback.answer(f"Время рассылки обновлено: {new_time}")
    if callback.message:
        await callback.message.answer(f"⏰ Ежедневный гороскоп будет приходить в <b>{new_time}</b>.")


@router.callback_query(F.data == "toggle:auto")
async def cb_toggle_auto(callback: CallbackQuery) -> None:
    if not callback.from_user:
        return
    user = await get_user(callback.from_user.id)
    if not user:
        return
    new_state = not user.is_active
    await update_user_field(callback.from_user.id, is_active=int(new_state))
    await callback.answer("Статус рассылки обновлён")
    if callback.message:
        await callback.message.edit_reply_markup(reply_markup=settings_inline_keyboard(new_state))


@router.message(F.text.regexp(r"^([01]\d|2[0-3]):[0-5]\d$"))
async def handle_custom_time(message: Message) -> None:
    if not message.from_user or not message.text:
        return
    if re.match(r"^([01]\d|2[0-3]):[0-5]\d$", message.text.strip()):
        new_time = message.text.strip()
        await update_user_field(message.from_user.id, notify_time=new_time)
        await message.answer(
            f"✅ Индивидуальное время рассылки установлено на <b>{new_time}</b>!",
            reply_markup=main_reply_keyboard(),
        )


async def dispatch_scheduled_horoscopes(bot: Bot) -> None:
    """
    Каждую минуту проверяет подписчиков: если наступило их утреннее время
    и сегодня им ещё не отправлялся выпуск — отправляет праздничный гороскоп.
    """
    subscribers = await get_active_subscribers()
    for user in subscribers:
        if not user.zodiac_sign:
            continue
        local_dt = user_local_now(user.tz_offset)
        current_hhmm = local_dt.strftime("%H:%M")
        today_str = local_dt.date().isoformat()

        if current_hhmm == user.notify_time and user.last_sent_date != today_str:
            try:
                record, _ = await get_or_create_daily_horoscope(user.zodiac_sign, local_dt.date())
                text = build_festive_horoscope_message(user, record, is_auto_morning=True)
                await bot.send_message(
                    chat_id=user.user_id,
                    text=text,
                    reply_markup=main_reply_keyboard(),
                )
                await update_user_field(user.user_id, last_sent_date=today_str)
                logger.info("Sent daily horoscope to user %s (%s)", user.user_id, user.zodiac_sign)
            except Exception as exc:
                logger.warning("Failed to send horoscope to %s: %s", user.user_id, exc)


async def main() -> None:
    if not BOT_TOKEN:
        raise RuntimeError("Не задан BOT_TOKEN в файле .env")

    await init_db()
    bot = Bot(token=BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    dp = Dispatcher()
    dp.include_router(router)

    scheduler = AsyncIOScheduler()
    scheduler.add_job(dispatch_scheduled_horoscopes, CronTrigger(second=0), args=[bot])
    scheduler.start()

    logger.info("AstroFestiveBot запущен и планировщик активен.")
    try:
        await dp.start_polling(bot)
    finally:
        scheduler.shutdown()
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
