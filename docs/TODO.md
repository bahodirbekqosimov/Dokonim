# Remaining work

For the developer or AI that continues this project.
Read first: `PROJECT_MAP.md` (local file, not in git), this file, `docs/MOCKUP_RULES.md`, `README.md`.

## 1. Where the project stands

- **Ready:** the backend API in `backend/` (Python, FastAPI, PostgreSQL, Redis). 64 addresses, 119 tests pass.
  It covers login and roles, customers, credit, payments, instalments, goods, sales, returns, deliveries,
  suppliers, cash desk, reports, Excel, offline sync, backups, subscriptions and the administrator.
  Do not write it again.
- **Not started:** the website (`frontend/`), the Android app and the Telegram service (`notifier/`).
- The backend also runs on the user's server: https://api.dokonim.bahodirbek.uz (an older version, see `git log`).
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
- [ ] Backups do not start by themselves. The command exists (`python -m app.cli nightly` or `schedule`), but nothing runs it yet.
- [ ] Open the monthly Excel report in real Excel and compare it with the customer's sample. Only its numbers were tested.
- [x] Measure the speed with a big shop, for example 50,000 sales. This was never tried. (Tested with 50k sales, 100k lines, 8k payments: customers 186 ms, card 31 ms, sales 1d/31d 35/638 ms, reports 1d/31d 50/408 ms, Excel 4.6 s, pull 43-150 ms, new sale 32 ms, backup 7.3 s / 14.6 MB. No bottleneck at 50k.)

### B. Website: base (V1)

- [ ] React + Vite with plain JavaScript in `frontend/`. The user chose JavaScript because the Android app will be made
      with Lynx, and Lynx uses React. Keep everything without screens (sync, rules, languages) in `frontend/src/core/`,
      without browser code, so that the Android app can use the same files.
- [ ] Installable web app (PWA) for Android Chrome and computers. It opens and works without internet.
- [ ] Copy of the shop's data on the phone (IndexedDB) and a queue of records that are not sent yet.
      Show the data as "server rows + queue on top", so a refused record disappears by itself.
- [ ] Sync by the protocol in section 4. Show how many records are waiting and when the last sync was.
- [ ] Debt, instalment and money rules in JavaScript. They must pass every example in `contract/*.json`.
- [ ] Login, opening a shop with an invite code, staying logged in, logout.
- [ ] PIN lock when the app opens (`pin_lock` in the settings). It must work without internet. Never keep the PIN itself.
- [ ] 10 languages: Uzbek Latin, Uzbek Cyrillic, Russian, English, Karakalpak, Kazakh, Kyrgyz, Tajik, Turkish, Arabic (right to left).
      Uzbek Latin uses the new alphabet: ö ğ ş ç.
- [ ] A "Back" button on every screen. Phone size first, but a computer must work too.
- [ ] A seller does not see owner-only screens. The server already refuses them.
- [ ] Screen for refused offline records (`/api/sync/rejects`).
- [ ] Notice when the subscription is ending, is late, or the shop is read-only.

### C. Website: customers and debts (V1)

- [ ] Home screen: total debt, number of debtors, late and due today, search, quick buttons.
- [ ] Customer list: search, sort by debt, name or date, archive.
- [ ] Customer page: debt by branch, instalments, all records with date and author, rating colour, limit, guarantor.
- [ ] Add and edit a customer. Write credit as one sum or as a list of goods, with a due date.
- [ ] Take a payment, full or partial, cash or card. Then a receipt text: "you paid ..., left ...".
- [ ] Credit limit: a warning the user can accept, or a full stop, depending on the setting.
- [ ] Reminders: late, today, tomorrow, without a date. One tap opens SMS or Telegram with a ready text.
- [ ] Statement for the customer as text and PDF, shared by Telegram or SMS. The rating must never be there.
- [ ] Buttons for call, SMS and Telegram.

### D. Website: sales and goods (V1)

- [ ] Product tiles, number pad for kilograms, fast typing ("shakar 2, non 2"), selling by sum ("sugar for 5000").
- [ ] Closing a sale: cash, card, credit, a mix, or instalments with a contract number.
- [ ] Warning when goods are sold below cost, with "Sell anyway" and "Fix the price".
- [ ] List of sales, return of goods in parts, editing with history, cancelling.
- [ ] Goods: categories, sizes, other units (qop and tonna), minimum stock, correction after counting.
- [ ] Goods arrived: the owner with prices, a seller only quantities. "Update the sale price?" with the suggestion.
- [ ] "Write the price" for deliveries a seller recorded. Goods sent back to a supplier.
- [ ] List of goods that are running out, with a suggested order.

### E. Website: suppliers, cash desk, reports, settings (V1)

- [ ] Suppliers: debt, deliveries, payments. Owner only.
- [ ] Cash desk: income, expenses, kinds of expenses, money taken home.
- [ ] Reports: end of day with expected cash, profit, month, Excel download. Owner only.
      The end of day should also work without internet from the data on the phone.
- [ ] Settings: shop, branches, 22 trade types with their first categories and units, sellers and their rights, language,
      PIN lock, limit mode, reminder days, SMS text, tax for Excel.
- [ ] Sample data to try the app, and "Delete the sample and start empty" (`/api/shop/wipe`). A real shop starts empty.
- [ ] Save the whole notebook as a file and share it to Telegram (`/api/reports/notebook`).

### F. After V1 (marked "Keyin" in the specification)

- [ ] Several baskets at once, estimates, SMS receipt. The server part is ready (`/api/baskets`).
- [ ] Bluetooth receipt printer.
- [ ] Prices in dollars with a rate. The server keeps `usd_rate` and `price_usd`.
- [ ] Customer groups, daily collection list, customer location. The server part is ready.
- [ ] Adding customers from phone contacts and from an Excel file. The server reads the file (`/api/customers/read-file`).
- [ ] Dark mode, large text, guide for the first opening.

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

- [ ] Administrator's page: shops, "I got the money", invite codes, new PIN for an owner. The server part is ready (`/api/admin/...`).
- [ ] Customer's own page opened with a QR code. The server part is ready (`/api/public/debt/{code}`).
- [ ] Page with the work of each seller (`/api/reports/sellers`). A detailed list of actions is not built.
- [ ] Barcode scanner with the phone camera. Items already have a `barcode` field.
- [ ] Connection with suppliers: the supplier writes the delivery, the shop confirms it. Not started at all.
- [ ] Automatic SMS. Needs a contract with an SMS company.
- [ ] Reading a delivery note from a photo. Needs a paid AI service.

### I. Android app

- [ ] Lynx (ReactLynx) with the shared `frontend/src/core/`. Test it in the Android emulator on this computer.

### J. Last check

- [ ] Try the whole day of a shop in a phone-size window: open, sell, lend, take a payment, receive goods, close the day.
- [ ] Two phones in one shop, one of them without internet for a while. Nothing may be lost or doubled.
- [ ] Look through a seller's phone data: no cost, no profit, no supplier sums.

## 4. How the phone talks to the server

Full list of addresses: start the API and open `http://127.0.0.1:8000/docs`.

**Login.** `POST /api/auth/login` gives an access token for 15 minutes and a refresh token for 90 days.
On 401 `login_again` call `/api/auth/refresh` once, then show the login screen.

**Errors** look like `{"error": "code", ...}`. The website translates the code.

**Sending.** `POST /api/sync/push` with up to 200 actions, oldest first:
`{"actions": [{"op": "uuid", "action": "sale.add", "data": {...}}]}`

- `data` is the same body as in the normal address, plus `id` (a uuid made on the phone) and `happened_at`.
  Give ids to the lines and to the sale inside a plan too, so later returns can point to them.
- Delete and cancel actions need only `{"id": ...}`. `customer.reminded` needs `id` and `happened_at`.
- Answers: `ok`, `duplicate`, `stale`, `rejected`. After any of them remove the action from the queue.
  With no internet, 401, 402 or 5xx keep the queue and try later.
- All action names are in `backend/app/services/sync_actions.py`.

**Receiving.** `GET /api/sync/pull?since=REV&key=KEY`. Repeat while `more` is true, then keep `rev` and `key`.
If `reset` is true, clear the copy on the phone first, but never the queue. Rows with `is_deleted` stay on the phone, hidden.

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
