# Remaining work

For the developer or AI that continues this project.
Read first: `PROJECT_MAP.md` (local file, not in git), this file, `docs/MOCKUP_RULES.md`, `README.md`.

## 1. Where the project stands

- **Ready:** the backend API in `backend/` (Python, FastAPI, PostgreSQL, Redis). 79 addresses for shops, 154 tests pass.
  It covers login and roles, customers, credit, payments, instalments, goods, sales, returns, deliveries,
  suppliers, cash desk, reports, Excel, offline sync, backups, subscriptions and the administrator.
  Do not write it again.
- **Ready:** the website in `frontend/`. Its shared part without screens is `frontend/src/core/`.
- **Ready:** the administrator's panel at `/admin` (`frontend/src/admin/`). It is only in Uzbek and does not use the shop's core.
- **Ready, tried only in the emulator:** the Android app in `mobile/`.
- **Not started:** the Telegram service (`notifier/`).
- The backend also runs on the user's server: https://api.dokonim.bahodirbek.uz (updated on 2026-12-29 to 189fc1b).
- Order given by the user: website on this computer first, then Vercel, then the Android app.

## 2. Rules set by the user

- Talk to the user in Uzbek. Code, comments, commit messages and `.md` files are in simple English.
- The backend stays in Python.
- The mockup in `Shablon/` is only a sample of the look and behaviour. Build the real app from scratch. Never change or publish it.
- Do not rush. Show the user the structure first, then write code.
- A code file has at most 300 lines. Each file starts with a short comment, each function has a short comment.
  Choose the simple solution: the user reads the code and must understand it.
- Commit after every finished change, only when the tests pass. The message says in plain words what changed.
  No AI names in commits. Never push without being asked.
- Do not put anything on a server until the user asks. The website may go to Vercel after it works well locally.
- Secrets live only in `.env`. Never print or commit them.
- Shop data is never deleted: `is_deleted`, `deleted_at`, `deleted_by`. A new item with an old name gets a new id.
- Keep `PROJECT_MAP.md` up to date. It is never committed.

## 3. Work, in this order

### A. Small gaps in the backend

- [x] The owner cannot change the shop name, their own name or their own phone number. (`PATCH /api/shop`, `PATCH /api/me`.)
- [x] A seller's phone number cannot be changed. Now the seller must be deleted and added again. (`PATCH /api/staff/{id}` accepts `phone`.)
- [x] Backups start by themselves on the user's server: every shop at 02:00 and the whole database at 02:30 (Tashkent time), kept for 30 days.
- [ ] A copy of the backups outside that server, and a copy of `BACKUP_KEY` in a safe place. If the server is lost now, the backups are lost too.
- [ ] Open the monthly Excel report in real Excel and compare it with the customer's sample. Only its numbers were tested.
- [x] Measure the speed with a big shop, for example 50,000 sales. This was never tried. (Tested with 50k sales, 100k lines, 8k payments: customers 186 ms, card 31 ms, sales 1d/31d 35/638 ms, reports 1d/31d 50/408 ms, Excel 4.6 s, pull 43-150 ms, new sale 32 ms, backup 7.3 s / 14.6 MB. No bottleneck at 50k.)

### B. Website (`frontend/`)

Ready: base, login, PIN lock, work without internet, customers and debts, instalments, reminders, statement, sale with a
basket, returns and corrections, goods with sizes and units, deliveries, suppliers, cash desk, reports, Excel, settings,
sellers, branches, estimates, baskets put aside, dollar prices, groups, collecting list with a map, import of customers,
barcode scanner, receipt printer, dark mode, large text, guide, administrator's panel (`/admin`), customer's page (`/q/CODE`).

- [x] The user's server has version 189fc1b (migration 0008, updated on 2026-12-29) and allows the website to call it directly.
- [x] The published website has a globe button for the language, a toothed wheel for the settings and "forgot PIN" on the login page.
- [x] The same three things are in the Android app since version 0.1.3.
- [x] Uzbek in the old Latin alphabet (o', g', sh, ch) is in the list of languages. The list is in `core/`, so the Android app has it too (since version 0.1.3).
- [ ] In February 2027 remove the `/api` line from `rewrites` in `frontend/vercel.json`. The website calls the server directly now;
      only pages that were opened before this change still use that line.
- [ ] Texts in 8 languages: run `node scripts/texts.mjs`. New texts were translated by free AIs, so a native speaker of
      each language should read them before real use.
- [ ] Try on a real Android phone: receipt printer over Bluetooth, barcode scanner, contacts, sending an SMS. A computer cannot check them.
- [ ] A page with the detailed list of what each seller did. Now there are only their totals in the report.

### G. Telegram service: `notifier/` (agreed with the user)

A separate Python service, so that a Telegram problem never stops sales.

- [ ] The main API saves a record and its message in one step. A background process hands messages to the notifier with a secret key.
- [ ] The notifier keeps a queue in Redis and tries again if Telegram does not answer. Every message has its own id, so it is not sent twice.
- [ ] The owner connects with a link from the app. They get: end of day, late debts, goods running out.
- [ ] The administrator gets: server errors, backup made or failed. Customers get nothing automatically.
- [ ] `/id` answers with the user's Telegram ID. It is hidden: not in the bot menu and not mentioned in `/start` or `/help`.
- [ ] Folders: `app/main.py`, `app/core/`, `app/routers/`, `app/services/` (queue), `app/bot/`, `tests/`.
- [ ] The user must create the bot in BotFather and put its token into `.env`.

### H. Next stages of the specification

- [ ] Connection with suppliers: the supplier writes the delivery, the shop confirms it. Not started at all.
- [ ] Automatic SMS. Needs a contract with an SMS company.
- [ ] Reading a delivery note from a photo. Needs a paid AI service.

### I. Android app (`mobile/`)

Lynx (ReactLynx) with the shared `frontend/src/core/`. The website must keep working after every change in `core/`.

Ready and tried in the emulator: all pages of the website except the administrator's page, the phone's memory (SQLite), the PIN
lock, dark colours, large text, Arabic from right to left, the Back button, the barcode scanner, printing through the phone's
print window, import of customers from a file or the phone book, the place of a customer. Records written in airplane mode reach
the server once. With 2000 customers, 1000 goods and 2500 debts the pages open in 0.1-0.3 seconds.

- [x] One APK for all processors (ARM and Intel), so it opens also in Waydroid. It brings the root certificates that old Androids do not know.
- [ ] Android 7.0 (only this version) cannot connect: the server's certificate has a P-384 key. On the server:
      `sudo certbot renew --cert-name api.dokonim.bahodirbek.uz --key-type ecdsa --elliptic-curve secp256r1 --force-renewal`.
      Android 5 and 6 cannot install the app (`minSdk` 24). They would need their own trust of the certificate and a test on such a phone.
- [x] The SMS button sends the SMS from the SIM card of the phone after a confirmation (`SmsModule.kt`, `SmsSheet.jsx`). If the phone does
      not allow it or has no SIM card, the SMS app of the phone opens with the ready text. Android 15 and newer refuse at first when the
      APK was downloaded; the window explains what to press in the settings.
- [x] Notifications (`core/data/notices.js`, `mobile/src/notices.js`, `Notices.kt`): at about 9 in the morning about debts whose day has come,
      also when the app is closed; at once about goods that have reached their minimum. The phone plans them itself for 30 days, no
      server is needed. A sale on another phone is known only after this phone has opened the app and downloaded it.
- [ ] Try on a real, cheap phone with the real server. Send a real SMS there: the emulator has only an imitation of a SIM card. Look
      whether the morning notification comes on phones that save battery strictly (Xiaomi, Oppo and others).
- [ ] Try a real Bluetooth receipt printer. The emulator has none, so this part was never run with a printer.
- [ ] A release for everybody (Play Store) signed with the owner's own key. Now the file is signed with the developer key of this
      computer. The own key must never be in git, and must not be lost. A phone must remove the old version once when the key changes.
      Google Play does not accept `SEND_SMS` for such an app: take that line out of `AndroidManifest.xml` for the Play version, then the
      SMS button opens the SMS app of the phone.
- [ ] If the website gets its own address, change `SITE_URL` in `mobile/android/app/build.gradle.kts` (customers' QR links).

### K. Test report of 29 December 2026

Somebody tried the published website as the owner of a shop. The four important points are done on the website, in the
Android app (0.1.5) and in the backend:

- [x] A cancelled payment, sale or return stays in the history of the customer, crossed out, with the name of the person and the time.
- [x] Receipts, the statement, the estimate and the end of the day have the whole date with the year, never "today".
- [x] The window of a product shows who corrected its stock, from what and to what (`GET /api/items/{id}/corrections`, owner only).
- [x] The question before a sale is cancelled names only what this sale has: goods, cash, a card payment or a debt.

Decided by the user on 2026-12-29:

- [x] A seller may cancel an own record for 15 minutes, the owner at any time. The phone showed the button for an hour, but the server
      refused after 15 minutes. Now both use the time of `contract/rights.json`. The Android app has it since version 0.1.6.

Not decided by the user:

- [ ] A cancelled cash sale without a customer is still not seen anywhere, only counted in the report of sellers.

Done after the second look of the same person on the evening of 29 December 2026 (website and Android app):

- [x] The customer is the first field when a credit is written. The buttons "1 week / 2 weeks / 1 month" show the day.
- [x] One form of the date everywhere: 5-yanvar 2027. The settings show the right time of the last backup.
- [x] Quick sale: the price on a tile has its own line, and all buttons of the basket stand in the bar at the bottom.
- [x] Every page marks its own button of the menu. A debt of 0 is green, not red.
- [x] The product form warns when a price is below the cost, also for sizes and bigger units.
- [x] The message for screen readers goes away together with the message on the screen.
- [x] Records in the history of a customer have no dark frame of the browser any more.
- [x] A customer with records, also cancelled ones, is never deleted: the archive is offered. The server refuses too. The question
      before a supplier is deleted says that the history goes away too, because suppliers have no archive.

Asked by the user on 2026-12-29:

- [x] The main administrator can delete a shop in the panel and bring it back. Records stay, a backup is made first, the phone
      numbers become free. Only people who left together with the shop come back.

### J. Last check

- [ ] Try the whole day of a shop in a phone-size window: open, sell, lend, take a payment, receive goods, close the day.
- [ ] Two phones in one shop, one of them without internet for a while. Nothing may be lost or doubled.
- [ ] Look through a seller's phone data: no cost, no profit, no supplier sums.

## 4. How the phone talks to the server

Full list of addresses: start the API and open `http://127.0.0.1:8000/docs`.

**Login.** `POST /api/auth/login` gives an access token for 15 minutes and a refresh token for 90 days.
On 401 `login_again` call `/api/auth/refresh` once, then show the login screen.

**Errors** look like `{"error": "code", ...}`. The website translates the code (`frontend/src/core/texts/errors.js`).

**Sending.** `POST /api/sync/push` with up to 200 actions, oldest first:
`{"actions": [{"op": "uuid", "action": "sale.add", "data": {...}}]}`

- `data` is the same body as in the normal address, plus `id` (a uuid made on the phone) and `happened_at`.
  Give ids to the lines and to the sale inside a plan too, so later returns can point to them.
- Delete and cancel actions need only `{"id": ...}`. `customer.reminded` needs `id` and `happened_at`.
- Answers: `ok`, `duplicate`, `stale`, `rejected`. After any of them remove the action from the queue.
  With no internet, 401, 402 or 5xx keep the queue and try later.
- All action names are in `backend/app/services/sync_actions.py`.

**Receiving.** `GET /api/sync/pull?since=REV&key=KEY`. Repeat while `more` is true, then keep `rev` and `key`.
If `reset` is true, clear the copy on the phone first, but never the queue. Rows with `is_deleted` stay on the phone, hidden;
`deleted_by` and `deleted_at` say who deleted them and when. When rows get a new field, raise `ROWS_VERSION` in
`backend/app/services/sync.py`: then every phone downloads all its rows once more.

**Things that are easy to miss**

- With internet, send a sale to `POST /api/sales` first, because only there the server can warn:
  409 `loss_warning` (repeat with `allow_loss`), `limit_warning` (repeat with `allow_over_limit`), `limit_blocked` (no way around).
  If there is no answer, put the same record with the same id into the queue.
- Records from the queue are never refused for these reasons. The server marks them: `at_loss`, `over_limit`, `over_debt`.
- A seller's phone has no cost, so it can warn about a loss only with internet.
- Phones get cash sales of the last 92 days and all credit records. Older days: `GET /api/sales?first=&last=` (up to 31 days).
- A phone that did not sync for about 90 days must clear its copy and download everything again.
- Money is whole so'm. Quantity has up to 3 decimals. `unit_size` is how many base units are in the chosen unit.
- A size of a product is an item with `parent_id`. The main item cannot be sold itself.
- An edited sale needs new ids for its lines.
- A stock correction is a difference (`-2`), not the new stock.

## 5. Where to look in the mockup

`Shablon/index (2).html` is the whole mockup in one file. Open it in a browser to see the look. Useful places in the code:

- `I18N_DATA`: 1036 Uzbek texts with ready translations into 8 languages (ru, en, tr, kk, ky, tg, kaa, ar). `cyrWord` makes Uzbek Cyrillic.
  The Uzbek texts there use the old alphabet. A native speaker should check the translations before real use.
- `TYPES`: 22 trade types with units, categories and sample goods.
- `parseLine`: fast typing. `stmtText`: statement. `remindText`: reminder. `openDayEnd`: end of day. `btConnect`: printer.
- Colours: green `#0a5a47`, text `#10201c`, card `#f1f5f3`, line `#dbe4df`, yellow `#ffe7a3`, red `#c8391f`.

Its known mistakes are in section 8 of `docs/MOCKUP_RULES.md`. Do not repeat them.

## 6. Questions for the customer

The backend already works in one way for each of them, so they do not stop the work.

1. Goods sent back to a supplier lower the debt by their price. Is that right?
2. Does money taken home lower the profit? Now it is shown separately and does not.
3. Should a seller see the loss warning? Now they see it without the cost.
4. May a seller add new goods? Now only the owner can.
5. Are the tax rate (4%) and the way of counting right? An accountant must check. The tax part is off by default.
