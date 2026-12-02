"""
Отдельный модуль-затычка для Render.com (keep-alive).
Поднимает лёгкий HTTP-сервер для health-check проверок Render и отправляет
HTTP-запрос каждые 4 минуты (240 секунд), чтобы бесплатный сервис не засыпал.

Запуск как отдельного скрипта:
    python keep_alive.py

Либо на Render в Start Command вместе с ботом:
    python keep_alive.py & python bot.py

Переменные окружения (необязательно):
    PORT                  - порт HTTP-сервера (Render задаёт сам, по умолчанию 10000)
    RENDER_EXTERNAL_URL   - публичный URL сервиса (Render задаёт автоматически)
    KEEP_ALIVE_URL        - свой URL для пинга (если нужно переопределить)
    KEEP_ALIVE_INTERVAL   - интервал запросов в секундах (по умолчанию 240 = 4 минуты)
"""

import json
import logging
import os
import signal
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [KEEP-ALIVE] %(levelname)s: %(message)s",
)
logger = logging.getLogger("keep_alive")

PORT = int(os.getenv("PORT", "10000"))
PING_INTERVAL_SECONDS = int(os.getenv("KEEP_ALIVE_INTERVAL", "240"))  # 4 минуты
TARGET_URL = (
    os.getenv("KEEP_ALIVE_URL")
    or os.getenv("RENDER_EXTERNAL_URL")
    or f"http://127.0.0.1:{PORT}/health"
).rstrip("/")


class HealthCheckHandler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        payload = json.dumps(
            {"status": "ok", "interval_sec": PING_INTERVAL_SECONDS}
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_HEAD(self) -> None:
        self.send_response(200)
        self.end_headers()

    def log_message(self, format: str, *args: object) -> None:
        # Отключаем лишний шум стандартного HTTPServer в логах
        return


def ping_once(url: str) -> None:
    req = urllib.request.Request(
        url,
        method="GET",
        headers={"User-Agent": "RenderKeepAlive/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            logger.info("Пинг %s -> HTTP %s", url, resp.status)
    except urllib.error.HTTPError as exc:
        logger.warning("Пинг %s -> HTTP %s", url, exc.code)
    except Exception as exc:
        logger.warning("Ошибка пинга %s: %s", url, exc)


def run_ping_loop(stop_event: threading.Event) -> None:
    logger.info(
        "Запущен цикл keep-alive: запрос к %s каждые %d сек.",
        TARGET_URL,
        PING_INTERVAL_SECONDS,
    )
    # Небольшая пауза, чтобы HTTP-сервер успел подняться перед первым запросом
    if stop_event.wait(5):
        return

    while not stop_event.is_set():
        ping_once(TARGET_URL)
        stop_event.wait(PING_INTERVAL_SECONDS)


def start_keep_alive_in_background() -> tuple[ThreadingHTTPServer, threading.Event]:
    stop_event = threading.Event()
    server = ThreadingHTTPServer(("0.0.0.0", PORT), HealthCheckHandler)

    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()
    logger.info("HTTP-затычка запущена на 0.0.0.0:%d", PORT)

    ping_thread = threading.Thread(
        target=run_ping_loop, args=(stop_event,), daemon=True
    )
    ping_thread.start()
    return server, stop_event


def main() -> None:
    server, stop_event = start_keep_alive_in_background()

    def handle_shutdown(_signum: int, _frame: object) -> None:
        logger.info("Остановка keep-alive...")
        stop_event.set()
        server.shutdown()
        server.server_close()
        sys.exit(0)

    signal.signal(signal.SIGINT, handle_shutdown)
    signal.signal(signal.SIGTERM, handle_shutdown)

    try:
        while not stop_event.is_set():
            time.sleep(1)
    except KeyboardInterrupt:
        handle_shutdown(signal.SIGINT, None)


if __name__ == "__main__":
    main()
