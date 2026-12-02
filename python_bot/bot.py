import asyncio
import datetime as dt
import html
import logging
import re
import sys
from pathlib import Path

# Позволяет запускать скрипт как из папки python_bot/, так и из корня проекта
sys.path.insert(0, str(Path(__file__).resolve().parent))

from aiogram import Bot, Dispatcher, F, Router
from aiogram.client.default import DefaultBotProperties
from aiogram.enums import ParseMode
from aiogram.filters import Command, CommandStart
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import (
    BotCommand,
    CallbackQuery,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    KeyboardButton,
    Message,
    ReplyKeyboardMarkup,
)
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from backup import (
    cancel_pending_debounce,
    force_backup_now,
    periodic_backup_check,
    reset_dirty_flag,
    restore_db_from_telegram,
    set_backup_bot,
    trigger_backup,
)
from config import ADMIN_ID, BOT_TOKEN, ZODIAC_SIGNS
from database import (
    UserProfile,
    get_active_subscribers,
    get_user,
    init_db,
    register_db_change_hook,
    update_user_field,
    upsert_user,
)
from formatter import build_festive_horoscope_message
from internet_fetcher import fetch_today_holiday, get_or_create_daily_horoscope

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

router = Router()

BOT_USERNAME = "my_super_santa26_bot"

BTN_TODAY_HOROSCOPE = "🔮 Мой гороскоп на сегодня"
BTN_PROFILE = "👤 Профиль"
BTN_MORNING_MAILING = "🌅 Утренняя рассылка"
BTN_HOLIDAY_TODAY = "🎉 Праздник дня"
BTN_INVITE_MENU = "💌 Инвайт и кнопки"


class ProfileStates(StatesGroup):
    waiting_name = State()
    waiting_date = State()


def normalize_text(text: str | None) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"[^\w\sа-яё]", " ", text.lower())
    return " ".join(cleaned.split())


def is_horoscope_phrase(message: Message) -> bool:
    norm = normalize_text(message.text)
    return "мой гороскоп на сегодня" in norm or "гороскоп на сегодня" in norm


def is_invite_phrase(message: Message) -> bool:
    norm = normalize_text(message.text)
    return any(
        kw in norm
        for kw in ("инвайт", "пригласить", "инлайн", "кнопки", "invite", "поделиться")
    )


def is_mailing_phrase(message: Message) -> bool:
    norm = normalize_text(message.text)
    return "рассылк" in norm


def is_profile_phrase(message: Message) -> bool:
    norm = normalize_text(message.text)
    return "профил" in norm


def parse_target_date(raw: str) -> dt.date | None:
    text = raw.strip()
    for fmt in ("%Y-%m-%d", "%d.%m.%Y", "%d/%m/%Y"):
        try:
            return dt.datetime.strptime(text, fmt).date()
        except ValueError:
            continue
    return None


def main_reply_keyboard() -> ReplyKeyboardMarkup:
    return ReplyKeyboardMarkup(
        keyboard=[
            [KeyboardButton(text=BTN_TODAY_HOROSCOPE)],
            [KeyboardButton(text=BTN_PROFILE), KeyboardButton(text=BTN_MORNING_MAILING)],
            [KeyboardButton(text=BTN_HOLIDAY_TODAY), KeyboardButton(text=BTN_INVITE_MENU)],
        ],
        resize_keyboard=True,
        is_persistent=True,
    )


def invite_and_actions_inline_keyboard(bot_username: str) -> InlineKeyboardMarkup:
    clean_username = bot_username.lstrip("@") or "my_super_santa26_bot"
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="🔮 Мой гороскоп на сегодня",
                    callback_data="action:today_horoscope",
                )
            ],
            [
                InlineKeyboardButton(text="👤 Профиль", callback_data="action:profile"),
                InlineKeyboardButton(text="🌅 Утренняя рассылка", callback_data="action:mailing"),
            ],
            [
                InlineKeyboardButton(text="🎉 Праздник дня", callback_data="action:holiday"),
                InlineKeyboardButton(text="♈ Сменить знак", callback_data="menu:choose_sign"),
            ],
            [
                InlineKeyboardButton(
                    text="💌 Пригласить друга",
                    switch_inline_query="Узнай свой праздничный гороскоп на сегодня!",
                ),
                InlineKeyboardButton(
                    text="➕ Добавить в группу",
                    url=f"https://t.me/{clean_username}?startgroup=true",
                ),
            ],
            [
                InlineKeyboardButton(
                    text=f"🔗 Ссылка на @{clean_username}",
                    url=f"https://t.me/{clean_username}?start=invite",
                )
            ],
        ]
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


def profile_inline_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="✏️ Изменить имя", callback_data="profile:edit_name"),
                InlineKeyboardButton(text="♈ Сменить знак", callback_data="menu:choose_sign"),
            ],
            [
                InlineKeyboardButton(text="📅 На какую дату", callback_data="profile:edit_date"),
                InlineKeyboardButton(text="🔄 Дата: сегодня", callback_data="profile:reset_date"),
            ],
            [
                InlineKeyboardButton(text="🌅 Утренняя рассылка", callback_data="action:mailing"),
            ],
        ]
    )


def mailing_consent_inline_keyboard() -> InlineKeyboardMarkup:
    return InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(text="✅ Согласен получать", callback_data="mailing:agree"),
                InlineKeyboardButton(text="🔕 Отключить рассылку", callback_data="mailing:disable"),
            ],
            [
                InlineKeyboardButton(text="⏰ 07:00", callback_data="set_time:07:00"),
                InlineKeyboardButton(text="⏰ 08:00", callback_data="set_time:08:00"),
                InlineKeyboardButton(text="⏰ 09:00", callback_data="set_time:09:00"),
                InlineKeyboardButton(text="⏰ 10:00", callback_data="set_time:10:00"),
            ],
        ]
    )


def user_local_now(tz_offset: int) -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=tz_offset)


def resolve_user_target_date(user: UserProfile) -> dt.date:
    if user.target_date:
        parsed = parse_target_date(user.target_date)
        if parsed is not None:
            return parsed
    return user_local_now(user.tz_offset).date()


def build_profile_message(user: UserProfile) -> str:
    sign_label = (
        f"{ZODIAC_SIGNS[user.zodiac_sign].symbol} {ZODIAC_SIGNS[user.zodiac_sign].ru_name}"
        if user.zodiac_sign and user.zodiac_sign in ZODIAC_SIGNS
        else "не выбран"
    )
    date_label = (
        parse_target_date(user.target_date).strftime("%d.%m.%Y")
        if user.target_date and parse_target_date(user.target_date)
        else f"сегодня ({user_local_now(user.tz_offset).strftime('%d.%m.%Y')})"
    )
    status_label = f"включена ({user.notify_time}) ✅" if user.is_active else "отключена 🔕"
    return (
        "👤 <b>Ваш профиль</b>\n\n"
        f"• <b>Имя:</b> {html.escape(user.first_name)}\n"
        f"• <b>Знак зодиака:</b> {sign_label}\n"
        f"• <b>На какую дату:</b> {date_label}\n"
        f"• <b>Утренняя рассылка:</b> {status_label}"
    )


async def send_horoscope_to_chat(
    target_message: Message,
    user_id: int,
    first_name: str,
    username: str | None,
) -> None:
    user = await get_user(user_id)
    if not user:
        user = await upsert_user(
            user_id=user_id,
            first_name=first_name or "Друг",
            username=username,
        )
    if not user.zodiac_sign:
        await target_message.answer(
            "Сначала выберите ваш знак зодиака, чтобы я подготовил индивидуальный гороскоп:",
            reply_markup=zodiac_inline_keyboard(),
        )
        return

    target_date = resolve_user_target_date(user)
    record, _ = await get_or_create_daily_horoscope(user.zodiac_sign, target_date)
    text = build_festive_horoscope_message(user, record, is_auto_morning=False)
    await target_message.answer(
        text,
        reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
    )


async def send_profile_card(
    target_message: Message,
    user_id: int,
    first_name: str,
    username: str | None,
) -> None:
    user = await get_user(user_id)
    if not user:
        user = await upsert_user(
            user_id=user_id,
            first_name=first_name or "Друг",
            username=username,
        )
    await target_message.answer(
        build_profile_message(user),
        reply_markup=profile_inline_keyboard(),
    )


async def send_mailing_consent_prompt(
    target_message: Message,
    user_id: int,
    first_name: str,
    username: str | None,
) -> None:
    user = await get_user(user_id)
    if not user:
        user = await upsert_user(
            user_id=user_id,
            first_name=first_name or "Друг",
            username=username,
        )
    status_label = "включена ✅" if user.is_active else "отключена 🔕"
    await target_message.answer(
        "🌅 <b>Запрос согласия на утреннюю рассылку</b>\n\n"
        f"Вы согласны ежедневно в <b>{user.notify_time}</b> (UTC+{user.tz_offset}) "
        "получать индивидуальный праздничный гороскоп?\n"
        f"Текущий статус: <b>{status_label}</b>\n\n"
        "Вы всегда можете подтвердить согласие или отключить рассылку кнопками ниже:",
        reply_markup=mailing_consent_inline_keyboard(),
    )


async def send_invite_card(target_message: Message) -> None:
    clean_username = BOT_USERNAME.lstrip("@")
    await target_message.answer(
        "💌 <b>Пригласите друзей и добавьте бота в чаты!</b>\n\n"
        f"Ссылка-приглашение: https://t.me/{clean_username}?start=invite\n\n"
        "Используйте кнопки под этим сообщением, чтобы поделиться гороскопом, "
        "добавить бота в группу или сразу открыть прогноз на сегодня:",
        reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
    )


@router.message(CommandStart())
async def cmd_start(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    user = await upsert_user(
        user_id=message.from_user.id,
        first_name=message.from_user.first_name or "Друг",
        username=message.from_user.username,
    )
    await message.answer(
        f"✨ <b>Добро пожаловать, {html.escape(user.first_name)}!</b>\n\n"
        "Я буду ежедневно в праздничном оформлении присылать ваш индивидуальный гороскоп "
        "с реальными праздниками дня и статистикой удачи из Интернета.\n\n"
        "Настройте имя, знак зодиака и дату в разделе <b>«👤 Профиль»</b> или напишите "
        "<b>«мой гороскоп на сегодня»</b>.\n\n"
        "👇 <b>Выберите ваш знак зодиака:</b>",
        reply_markup=zodiac_inline_keyboard(),
    )
    await message.answer(
        "Главное меню готово:",
        reply_markup=main_reply_keyboard(),
    )


@router.message(Command("profile"))
async def cmd_profile(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_profile_card(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(Command("mailing"))
async def cmd_mailing(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_mailing_consent_prompt(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(Command("invite", "menu"))
async def cmd_invite(message: Message, state: FSMContext) -> None:
    await state.clear()
    await send_invite_card(message)


@router.message(Command("horoscope", "today"))
async def cmd_today(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_horoscope_to_chat(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(Command("backup", "becap2"))
async def cmd_backup(message: Message) -> None:
    if ADMIN_ID is not None and (not message.from_user or message.from_user.id != ADMIN_ID):
        await message.answer("Команда доступна только администратору бота.")
        return
    ok, status_msg = await force_backup_now(force=True)
    prefix = "✅" if ok else "⚠️"
    await message.answer(f"{prefix} {status_msg}")


@router.message(ProfileStates.waiting_name, F.text)
async def process_profile_name(message: Message, state: FSMContext) -> None:
    if not message.from_user or not message.text:
        return
    new_name = message.text.strip()[:64]
    if not new_name:
        await message.answer("Введите непустое имя:")
        return
    await update_user_field(message.from_user.id, first_name=new_name)
    await state.clear()
    user = await get_user(message.from_user.id)
    if user:
        await message.answer(
            f"✅ Имя обновлено!\n\n{build_profile_message(user)}",
            reply_markup=profile_inline_keyboard(),
        )


@router.message(ProfileStates.waiting_date, F.text)
async def process_profile_date(message: Message, state: FSMContext) -> None:
    if not message.from_user or not message.text:
        return
    raw = message.text.strip().lower()
    if raw in ("сегодня", "сброс", "reset", "today"):
        await update_user_field(message.from_user.id, target_date=None)
        await state.clear()
        user = await get_user(message.from_user.id)
        if user:
            await message.answer(
                f"✅ Дата сброшена на сегодняшнюю!\n\n{build_profile_message(user)}",
                reply_markup=profile_inline_keyboard(),
            )
        return

    parsed = parse_target_date(message.text)
    if parsed is None:
        await message.answer(
            "❌ Неверный формат даты. Введите дату в формате <code>ДД.ММ.ГГГГ</code> "
            "(например, <code>05.12.2026</code>) или напишите <code>сегодня</code>."
        )
        return

    await update_user_field(message.from_user.id, target_date=parsed.isoformat())
    await state.clear()
    user = await get_user(message.from_user.id)
    if user:
        await message.answer(
            f"✅ Дата сохранена: <b>{parsed.strftime('%d.%m.%Y')}</b>\n\n{build_profile_message(user)}",
            reply_markup=profile_inline_keyboard(),
        )


@router.callback_query(F.data == "profile:edit_name")
async def cb_profile_edit_name(callback: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(ProfileStates.waiting_name)
    await callback.answer()
    if callback.message:
        await callback.message.answer("✏️ Введите ваше <b>Имя</b>:")


@router.callback_query(F.data == "profile:edit_date")
async def cb_profile_edit_date(callback: CallbackQuery, state: FSMContext) -> None:
    await state.set_state(ProfileStates.waiting_date)
    await callback.answer()
    if callback.message:
        await callback.message.answer(
            "📅 Введите, <b>на какую дату</b> нужен гороскоп, в формате <code>ДД.ММ.ГГГГ</code> "
            "(например, <code>05.12.2026</code>) или напишите <code>сегодня</code>:"
        )


@router.callback_query(F.data == "profile:reset_date")
async def cb_profile_reset_date(callback: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    if not callback.from_user:
        return
    await update_user_field(callback.from_user.id, target_date=None)
    await callback.answer("Дата сброшена на сегодняшнюю")
    user = await get_user(callback.from_user.id)
    if callback.message and user:
        await callback.message.answer(
            build_profile_message(user),
            reply_markup=profile_inline_keyboard(),
        )


@router.callback_query(F.data == "action:profile")
async def cb_profile(callback: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    if not callback.from_user or not callback.message:
        return
    await callback.answer()
    await send_profile_card(
        callback.message,
        callback.from_user.id,
        callback.from_user.first_name or "Друг",
        callback.from_user.username,
    )


@router.callback_query(F.data == "action:mailing")
async def cb_mailing(callback: CallbackQuery, state: FSMContext) -> None:
    await state.clear()
    if not callback.from_user or not callback.message:
        return
    await callback.answer()
    await send_mailing_consent_prompt(
        callback.message,
        callback.from_user.id,
        callback.from_user.first_name or "Друг",
        callback.from_user.username,
    )


@router.callback_query(F.data == "mailing:agree")
async def cb_mailing_agree(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    await update_user_field(callback.from_user.id, is_active=1)
    await callback.answer("Согласие подтверждено! Рассылка включена ✅")
    await callback.message.answer(
        "✅ <b>Согласие на утреннюю рассылку подтверждено!</b>\n"
        "Ежедневный гороскоп будет приходить по вашему расписанию.",
        reply_markup=main_reply_keyboard(),
    )


@router.callback_query(F.data == "mailing:disable")
async def cb_mailing_disable(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    await update_user_field(callback.from_user.id, is_active=0)
    await callback.answer("Утренняя рассылка отключена 🔕")
    await callback.message.answer(
        "🔕 <b>Утренняя рассылка отключена.</b>\n"
        "Вы можете снова включить её в любой момент через «🌅 Утренняя рассылка» "
        "или вручную запрашивать прогноз кнопкой «🔮 Мой гороскоп на сегодня».",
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
        target_date = resolve_user_target_date(user)
        record, _ = await get_or_create_daily_horoscope(sign_key, target_date)
        text = build_festive_horoscope_message(user, record, is_auto_morning=False)
        await callback.message.answer(
            f"✅ Отлично! Знак <b>{zodiac.symbol} {zodiac.ru_name}</b> сохранён в профиле.",
            reply_markup=main_reply_keyboard(),
        )
        await callback.message.answer(
            text,
            reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
        )


@router.callback_query(F.data == "action:today_horoscope")
async def cb_today_horoscope(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    await callback.answer("Открываю гороскоп на сегодня")
    await send_horoscope_to_chat(
        callback.message,
        callback.from_user.id,
        callback.from_user.first_name or "Друг",
        callback.from_user.username,
    )


@router.callback_query(F.data == "action:holiday")
async def cb_holiday(callback: CallbackQuery) -> None:
    if not callback.from_user or not callback.message:
        return
    user = await get_user(callback.from_user.id)
    target_date = resolve_user_target_date(user) if user else user_local_now(3).date()
    holiday = await fetch_today_holiday(target_date)
    await callback.answer()
    await callback.message.answer(
        f"🎊 <b>Праздник дня ({target_date.strftime('%d.%m.%Y')}):</b>\n\n"
        f"🎉 <b>{holiday['holiday_title']}</b>\n"
        f"{holiday['holiday_summary']}\n\n"
        f"🌐 <i>Источник: {holiday['holiday_source']}</i>",
        reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
    )


@router.callback_query(F.data == "action:invite")
async def cb_invite(callback: CallbackQuery) -> None:
    await callback.answer()
    if callback.message:
        await send_invite_card(callback.message)


@router.message(is_horoscope_phrase)
async def handle_my_horoscope_today(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_horoscope_to_chat(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(is_profile_phrase)
async def handle_profile(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_profile_card(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(is_mailing_phrase)
async def handle_mailing_request(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    await send_mailing_consent_prompt(
        message,
        message.from_user.id,
        message.from_user.first_name or "Друг",
        message.from_user.username,
    )


@router.message(is_invite_phrase)
async def handle_invite_request(message: Message, state: FSMContext) -> None:
    await state.clear()
    await send_invite_card(message)


@router.message(F.text == BTN_HOLIDAY_TODAY)
async def handle_holiday_today(message: Message, state: FSMContext) -> None:
    await state.clear()
    if not message.from_user:
        return
    user = await get_user(message.from_user.id)
    target_date = resolve_user_target_date(user) if user else user_local_now(3).date()
    holiday = await fetch_today_holiday(target_date)
    await message.answer(
        f"🎊 <b>Праздник дня ({target_date.strftime('%d.%m.%Y')}):</b>\n\n"
        f"🎉 <b>{holiday['holiday_title']}</b>\n"
        f"{holiday['holiday_summary']}\n\n"
        f"🌐 <i>Источник: {holiday['holiday_source']}</i>",
        reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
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


@router.message(F.chat.type == "private")
async def handle_private_fallback(message: Message) -> None:
    await message.answer(
        "Напишите <b>«мой гороскоп на сегодня»</b>, откройте <b>«👤 Профиль»</b> или выберите действие ниже 👇",
        reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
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
                    reply_markup=invite_and_actions_inline_keyboard(BOT_USERNAME),
                )
                await update_user_field(user.user_id, last_sent_date=today_str)
                logger.info("Sent daily horoscope to user %s (%s)", user.user_id, user.zodiac_sign)
            except Exception as exc:
                logger.warning("Failed to send horoscope to %s: %s", user.user_id, exc)


async def main() -> None:
    global BOT_USERNAME
    if not BOT_TOKEN:
        raise RuntimeError("Не задан BOT_TOKEN в файле .env")

    bot = Bot(token=BOT_TOKEN, default=DefaultBotProperties(parse_mode=ParseMode.HTML))
    set_backup_bot(bot)
    register_db_change_hook(trigger_backup)

    # Восстанавливаем БД из закреплённого becap2.db в ТГК до инициализации таблиц
    await restore_db_from_telegram()
    await init_db()
    reset_dirty_flag()

    try:
        me = await bot.get_me()
        if me.username:
            BOT_USERNAME = me.username
        await bot.set_my_commands(
            [
                BotCommand(command="start", description="Запустить бота и выбрать знак"),
                BotCommand(command="today", description="Мой гороскоп на сегодня"),
                BotCommand(command="profile", description="Профиль (имя, знак, дата)"),
                BotCommand(command="mailing", description="Согласие на утреннюю рассылку"),
                BotCommand(command="invite", description="Призвать инвайт-кнопки"),
                BotCommand(command="backup", description="Отправить becap2.db в ТГК"),
            ]
        )
    except Exception as exc:
        logger.warning("Не удалось получить username/команды бота: %s", exc)

    dp = Dispatcher()
    dp.include_router(router)

    @dp.shutdown()
    async def on_shutdown() -> None:
        logger.info("Остановка бота: принудительно отправляю бэкап в ТГК...")
        cancel_pending_debounce()
        await force_backup_now(force=True)

    scheduler = AsyncIOScheduler()
    scheduler.add_job(dispatch_scheduled_horoscopes, CronTrigger(second=0), args=[bot])
    scheduler.add_job(periodic_backup_check, "interval", minutes=2)
    scheduler.start()

    logger.info("Бот @%s запущен, авто-бэкап в ТГК и планировщик активны.", BOT_USERNAME)
    try:
        await dp.start_polling(bot, tasks_shutdown_timeout=15)
    finally:
        if scheduler.running:
            scheduler.shutdown(wait=False)
        await bot.session.close()


if __name__ == "__main__":
    asyncio.run(main())
