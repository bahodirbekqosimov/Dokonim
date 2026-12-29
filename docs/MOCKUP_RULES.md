# Rules taken from the mockup (version 7.2.1)

Source: `Shablon/` (local only) and the technical specification.
This file tells the backend what to calculate. Money is in whole so'm. Quantity has up to 3 decimals.

## 1. Customer debt

- Debt = credit part of sales - payments - returns that were taken off the debt.
- Credit part of a sale = total - amount paid at once.
- Debt is counted per customer and per branch.
- A payment cannot be larger than the current debt.
- A return can lower the debt only down to zero. The rest is returned in cash or to a card.
- Payments and returns close the oldest debt first. Instalment plans are counted separately.
- Only a customer added by mistake can be deleted. One with any sale or payment, also a cancelled one, goes to the
  archive, so the history of money never disappears. A new record shows the customer in the list again.

## 2. Closing a sale

- Payment: cash, card, credit, or a mix (cash + card + the rest on credit).
- A sale with a credit part needs a customer. A due date is optional.
- Each sale line keeps its own copy of the name, price, unit and cost at the time of sale.
  Later price changes must not change old sales or old profit.
- "Quick" lines have only a name and a sum. They do not move stock and have no cost.
- A line is a loss when its price is below its cost. The seller is warned but can continue.

## 3. Returns and edits

- A line can be returned in parts, but never more than was sold.
- A sale that has returns, or belongs to an instalment plan, cannot be edited.
- An edit keeps history: when, who, and what it was before.
- The owner can always edit. A seller can edit only if the owner allows it.

## 4. Credit limit and rating

- Limit: warn when debt after the sale is above the limit. The owner can choose to block it instead.
- A debt is late when it is still open 7 days after its due date.
  With no due date, the due date is the sale date + reminder days (default 14).
- Rating: no late debts = green; late share up to 1/3 = yellow; more = red.
- The rating is never shown on statements, receipts, SMS or exports.

## 5. Instalment plan (no interest)

- 3, 4, 6, 9 or 12 months. Monthly sum = rest / months, rounded up to 1,000. The last month takes the remainder.
- If the first date is the 31st, shorter months use their last day.
- Creating a plan also creates one credit sale. Payments fill the months in order.

## 6. Stock and cost

- Stock and cost are kept in the base unit. Example: 1 tonna = 20 qop.
- Stock is optional: an item without stock is not counted.
- Average cost = (old stock x old cost + new quantity x new cost) / total quantity.
  Negative old stock counts as zero.
- Suggested sale price = old price x new cost / old cost, rounded to 100. It is never changed automatically.
- If a seller records incoming goods, the last cost is used. If unknown, it is 0 and the owner must fill it in.
- Low stock: stock <= minimum. Suggested order = 2 x minimum - stock, but at least the minimum.

## 7. Suppliers, cash desk and profit

- Debt to a supplier = goods received - paid at once - later payments.
- Expected cash = cash sales + cash paid on credit sales + debt payments + cash income
  - supplier payments in cash - cash expenses - cash returns.
- Gross profit = sales - cost of goods sold (returns are subtracted).
- Net profit = gross profit - expenses.
- Items without a cost are left out of profit and listed separately. Cost is never guessed.

## 8. Problems in the mockup that we must not copy

| Problem | What we do |
|---|---|
| Any logged-in seller can change any record through sync | The server checks the role for every record |
| Cost data is stored on the seller's phone, only hidden on screen | The server does not send cost to sellers without permission |
| Seller sees supplier debt, daily report and the "wipe data" button | Owner only, as the specification says |
| Stock is sent as a ready number, so two phones overwrite each other | Stock is calculated from movements |
| Owner settings (limit mode, seller edit permission, reminder days) are not synced | Settings are stored on the server |
| Cancelled sales and cash records are really deleted | `is_deleted`, `deleted_at`, `deleted_by` |
| Debt payment has no payment method, so card payments count as cash | Save the method for every payment |
| If two offline phones both take the full payment, the extra money is hidden (debt stops at 0) | Keep both payments and show the overpayment |
| Contract number is "count + 1", so two phones can create the same one | The server gives the final number |
| Editing an item with sizes loses the cost of each size | Cost is a separate field that an item edit does not touch |
| "Forgot PIN" on the lock screen deletes everything without a PIN | The owner resets a seller's PIN; the owner's PIN is reset by the admin |

## 9. Open questions for the customer

1. The specification lists "return" for suppliers, but the mockup has only "received" and "paid". How should it work?
2. The seller loss warning lets the seller guess the cost. Show it only to the owner?
3. Is money taken home an expense that lowers profit, or shown separately? In the mockup it lowers profit.
4. Answered: the sample file has the sheets Kirim, Sotuv, Xarajatlar and Oylik hisobot. The report follows it.
   Still open: the tax rate and method must be checked with an accountant.
5. In the mockup each trade type is a separate shop window. Is a branch the same thing, or can one branch have several trade types?

## 10. What the backend does while questions are open

- Goods sent back to a supplier lower the debt by their price. Money given back at once can be written too.
- The loss warning is shown to sellers too, but without the cost number.
- Money taken home is a separate line. It lowers expected cash, not profit.
- One branch can have several trade types.
- Only the owner adds, edits and counts goods. A seller records only the quantity of a delivery.
