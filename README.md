# Moscow Arbitrage Bot

Новая самостоятельная основа проекта: Next.js Mini App + Supabase + отдельный Telegram polling worker.

## Что уже реализовано
- Тёмный адаптивный интерфейс.
- Капитал по умолчанию 600 000 ₽.
- Расчёт только в правильном направлении: покупка USD по `bank_sells`, продажа по `bank_buys`.
- Фиксированная комиссия 200 ₽ за полный цикл, без комиссии за каждый доллар.
- Фильтры доходности: 3–5 тыс., 5–8 тыс., 8 тыс. ₽ и выше.
- Отдельные разделы связок, касс, истории и настроек.
- История хранит только завершённые сделки.
- API принимает котировки; демонстрационные котировки не создаются.

## Запуск Mini App локально
Требуется Node.js 20+.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Откройте http://localhost:3000.

## Supabase
1. Создайте бесплатный проект Supabase.
2. Выполните SQL из `supabase/schema.sql` в SQL Editor.
3. Заполните `NEXT_PUBLIC_SUPABASE_URL` и `SUPABASE_SERVICE_ROLE_KEY` в `.env.local`.
4. Никогда не публикуйте `SUPABASE_SERVICE_ROLE_KEY` в клиентском коде.

Без Supabase интерфейс запускается в демонстрационном пустом состоянии, но запись данных и история будут недоступны.

## Telegram worker
Требуется Python 3.11+.

```bash
cd bot
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env
python bot.py
```

Задайте `TELEGRAM_BOT_TOKEN`. Для доступа к данным worker использует Supabase REST API и `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`.

## Важные ограничения первой версии
- Курсы не выдумываются и не подставляются автоматически. Нужен подключённый и проверенный источник котировок конкретных касс.
- Географические зоны касс нужно подтвердить и заполнить в базе; `unknown` не участвует в фильтрации зон.
- Автоматический сбор котировок пока не подключён к официальным банковским API/страницам. Пока источник не подключён, бот не должен показывать фиктивные связки.
- Для production добавьте Telegram Mini App initData validation перед открытием персональных данных и изменением капитала.


## Fast scanner runtime

The scanner now separates bank polling from route delivery:
- `GET /api/scanner/scan?capital=600000` serves cached official quotes and recalculates routes for the requested capital.
- `POST /api/scanner/refresh` refreshes bank sources (protected by `SCANNER_REFRESH_SECRET`).
- `GET /api/scanner/status` reports cache and provider status.
- Supabase stores the latest snapshot when configured; without Supabase, cache is process-local.
- See [scanner/DEPLOYMENT.md](scanner/DEPLOYMENT.md) for Docker/VPS setup and a five-minute cron schedule.

The initial VPS profile is 2 vCPU / 4 GB RAM / 40 GB SSD. No GPU is required. Deployment remains manual and is not triggered by code changes.
