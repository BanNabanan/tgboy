import asyncio
import logging
import os
from datetime import datetime
from typing import Optional

import aiosqlite
from aiogram import Bot, types
from aiogram.types import FSInputFile

from config import BACKUP_CHAT_ID, BACKUP_FILENAME, DB_PATH
from database import open_db

logger = logging.getLogger(__name__)

_backup_bot: Optional[Bot] = None
backup_lock = asyncio.Lock()
backup_dirty = False
backup_debounce_task: Optional[asyncio.Task] = None


def set_backup_bot(bot: Bot) -> None:
    global _backup_bot
    _backup_bot = bot


def reset_dirty_flag() -> None:
    global backup_dirty
    backup_dirty = False


def cancel_pending_debounce() -> None:
    global backup_debounce_task
    if backup_debounce_task and not backup_debounce_task.done():
        backup_debounce_task.cancel()
    backup_debounce_task = None


def is_valid_sqlite_file(path: str) -> bool:
    if not os.path.exists(path) or os.path.getsize(path) < 100:
        return False
    try:
        with open(path, "rb") as f:
            return f.read(16) == b"SQLite format 3\x00"
    except OSError:
        return False


def remove_db_files() -> None:
    for suffix in ("", "-wal", "-shm"):
        p = f"{DB_PATH}{suffix}"
        if os.path.exists(p):
            os.remove(p)


async def create_db_snapshot(snapshot_path: str) -> None:
    """Создаёт консистентную копию живой БД (включая WAL-журнал)."""
    if os.path.exists(snapshot_path):
        os.remove(snapshot_path)
    async with open_db() as src:
        async with aiosqlite.connect(snapshot_path) as dst:
            await src.backup(dst)


async def force_backup_now(force: bool = False) -> tuple[bool, str]:
    """Сохраняет базу файлом becap2.db в Telegram-канал (ТГК) и закрепляет его."""
    global backup_dirty

    if _backup_bot is None:
        return False, "Экземпляр бота ещё не инициализирован."
    if not BACKUP_CHAT_ID:
        return False, "BACKUP_CHAT_ID не задан в переменных окружения."
    if not os.path.exists(DB_PATH):
        return False, "Файл базы данных ещё не создан."
    if not force and not backup_dirty:
        return True, "Изменений нет."

    async with backup_lock:
        if not force and not backup_dirty:
            return True, "Изменений нет."

        snapshot_path = f"{DB_PATH}.snapshot"
        try:
            await create_db_snapshot(snapshot_path)

            old_pinned_id = None
            try:
                chat = await _backup_bot.get_chat(BACKUP_CHAT_ID)
                if isinstance(chat.pinned_message, types.Message):
                    old_pinned_id = chat.pinned_message.message_id
            except Exception as exc:
                logger.warning("Не удалось проверить старый закреп в BACKUP_CHAT_ID: %s", exc)

            msg = await _backup_bot.send_document(
                chat_id=BACKUP_CHAT_ID,
                document=FSInputFile(snapshot_path, filename=BACKUP_FILENAME),
                caption=(
                    f"☁️ Авто-бэкап БД <b>{BACKUP_FILENAME}</b>\n"
                    f"🕒 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}"
                ),
                disable_notification=True,
            )

            try:
                await _backup_bot.pin_chat_message(
                    chat_id=BACKUP_CHAT_ID,
                    message_id=msg.message_id,
                    disable_notification=True,
                )
                if old_pinned_id and old_pinned_id != msg.message_id:
                    try:
                        await _backup_bot.delete_message(
                            chat_id=BACKUP_CHAT_ID,
                            message_id=old_pinned_id,
                        )
                    except Exception:
                        pass
            except Exception as pin_exc:
                logger.warning("Файл %s отправлен в ТГК, но не удалось закрепить: %s", BACKUP_FILENAME, pin_exc)

            backup_dirty = False
            logger.info("Облачный бэкап %s успешно отправлен в ТГК.", BACKUP_FILENAME)
            return True, f"Бэкап {BACKUP_FILENAME} успешно отправлен в ТГК!"
        except Exception as exc:
            logger.exception("Ошибка при отправке бэкапа %s в ТГК: %s", BACKUP_FILENAME, exc)
            return False, f"Ошибка сохранения бэкапа: {exc}"
        finally:
            if os.path.exists(snapshot_path):
                try:
                    os.remove(snapshot_path)
                except OSError:
                    pass


async def _debounced_backup_worker() -> None:
    await asyncio.sleep(2)
    await force_backup_now(force=False)


def trigger_backup() -> None:
    """Помечает БД изменённой и планирует быструю отправку becap2.db в ТГК."""
    global backup_dirty, backup_debounce_task
    backup_dirty = True
    if not BACKUP_CHAT_ID:
        return

    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return

    if backup_debounce_task and not backup_debounce_task.done():
        backup_debounce_task.cancel()
    backup_debounce_task = loop.create_task(_debounced_backup_worker())


async def periodic_backup_check() -> None:
    if backup_dirty:
        await force_backup_now(force=False)


async def is_local_db_empty() -> bool:
    if not os.path.exists(DB_PATH):
        return True
    try:
        async with open_db() as db:
            async with db.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
            ) as cursor:
                if not await cursor.fetchone():
                    return True
            async with db.execute("SELECT COUNT(*) FROM users") as cursor:
                users_cnt = (await cursor.fetchone())[0]
            async with db.execute("SELECT COUNT(*) FROM daily_horoscope_cache") as cursor:
                cache_cnt = (await cursor.fetchone())[0]
            return users_cnt == 0 and cache_cnt == 0
    except Exception:
        return True


async def restore_db_from_telegram() -> bool:
    """Восстанавливает БД из закреплённого файла becap2.db в ТГК при старте сервера."""
    if _backup_bot is None:
        return False
    if not BACKUP_CHAT_ID:
        logger.warning("BACKUP_CHAT_ID не задан: авто-восстановление при перезапуске отключено.")
        return False

    if not await is_local_db_empty():
        logger.info("Локальная база уже содержит данные, восстановление не требуется.")
        return False

    tmp_path = f"{DB_PATH}.restore"
    try:
        chat = await _backup_bot.get_chat(BACKUP_CHAT_ID)
        pinned = chat.pinned_message
        if not isinstance(pinned, types.Message) or not pinned.document:
            logger.info("В BACKUP_CHAT_ID нет закреплённого файла %s.", BACKUP_FILENAME)
            return False

        tg_file = await _backup_bot.get_file(pinned.document.file_id)
        await _backup_bot.download_file(tg_file.file_path, destination=tmp_path)

        if not is_valid_sqlite_file(tmp_path):
            logger.error("Скачанный из ТГК файл не является корректной базой SQLite.")
            return False

        remove_db_files()
        os.replace(tmp_path, DB_PATH)
        logger.info("База данных успешно восстановлена из %s в ТГК!", BACKUP_FILENAME)
        return True
    except Exception as exc:
        logger.exception("Не удалось восстановить БД из ТГК: %s", exc)
        return False
    finally:
        if os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except OSError:
                pass
