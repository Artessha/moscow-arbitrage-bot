import os, time, requests

TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
API = f"https://api.telegram.org/bot{TOKEN}"
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

def telegram(method, payload=None):
    r = requests.post(f"{API}/{method}", json=payload or {}, timeout=30)
    r.raise_for_status()
    return r.json()

def get_updates(offset=None):
    p = {"timeout": 25}
    if offset is not None: p["offset"] = offset
    r = requests.get(f"{API}/getUpdates", params=p, timeout=35)
    r.raise_for_status()
    return r.json().get("result", [])

def dashboard_text():
    if not SUPABASE_URL or not SUPABASE_KEY:
        return "База данных не подключена. Настройте SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY."
    headers = {"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}"}
    r = requests.get(f"{SUPABASE_URL}/rest/v1/quotes?select=*&is_branch_specific=eq.true&order=observed_at.desc&limit=1000", headers=headers, timeout=20)
    if not r.ok:
        return "Не удалось получить котировки из базы. Проверьте подключение."
    rows = r.json()
    fresh = [q for q in rows if 0 <= time.time() - __import__("datetime").datetime.fromisoformat(q["observed_at"].replace("Z","+00:00")).timestamp() <= 1800]
    return f"Свежих котировок отдельных касс: {len(fresh)}.\\nКапитал по умолчанию: 600 000 ₽.\\nКомиссия за полный цикл: 200 ₽.\\nПока нет подключённого расчёта маршрутов — фиктивные связки не показываются."

def handle(message):
    chat_id = message["chat"]["id"]
    text = (message.get("text") or "").strip().lower()
    if text in ("/start", "старт"):
        reply = "Moscow Arbitrage Bot\\n\\nВыберите действие: /deals — связки, /capital — капитал, /help — помощь."
    elif text in ("/deals", "связки"):
        reply = dashboard_text()
    elif text == "/capital":
        reply = "Рабочий капитал: 600 000 ₽. Изменение капитала будет подключено после реализации пользовательского профиля."
    elif text == "/help":
        reply = "/deals — состояние котировок и связок\\n/capital — рабочий капитал"
    else:
        reply = "Команда не распознана. Напишите /help."
    telegram("sendMessage", {"chat_id": chat_id, "text": reply})

def main():
    if not TOKEN:
        raise SystemExit("Set TELEGRAM_BOT_TOKEN environment variable")
    offset = None
    while True:
        try:
            for update in get_updates(offset):
                offset = update["update_id"] + 1
                if "message" in update:
                    handle(update["message"])
        except Exception as exc:
            print(f"Polling error: {exc}", flush=True)
            time.sleep(5)

if __name__ == "__main__":
    main()
