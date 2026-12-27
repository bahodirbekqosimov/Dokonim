// Rounding rules for money. The backend has the same rules; both pass contract/money.json.

/** Removes tiny mistakes of decimal numbers, for example 0.1 + 0.2. */
function clean(value, decimals = 6) {
  return Number(value.toFixed(decimals));
}

/** Rounds to whole so'm, half up. Minus numbers are rounded in the same way. */
export function whole(value) {
  const rounded = Math.round(clean(Math.abs(value)));
  return value < 0 ? -rounded : rounded;
}

/** Rounds a quantity to 3 decimals, as the server stores it. */
export function roundQuantity(value) {
  return Math.round(clean(value * 1000)) / 1000;
}

/** Rounds an average cost to 4 decimals. */
function roundCost(value) {
  return Math.round(clean(value * 10000)) / 10000;
}

/**
 * Sum of one line. `given` is used when goods are sold by sum ("sugar for 5000").
 * Returns null if the given sum does not fit quantity x price.
 */
export function lineTotal(quantity, price, given = null) {
  const exact = clean(quantity * price);
  if (given === null) return whole(exact);
  return Math.abs(exact - given) <= price / 1000 + 1 ? given : null;
}

/** Average cost after a delivery. Unknown old cost or no old stock: the new cost. */
export function averageCost(stock, cost, quantity, unitCost) {
  if (cost === null || cost <= 0 || stock <= 0) return roundCost(unitCost);
  return roundCost((stock * cost + quantity * unitCost) / (stock + quantity));
}

/** Average cost after goods leave the stock at their own price. */
export function costWithout(stock, cost, quantity, unitCost) {
  const left = stock - quantity;
  const value = stock * cost - quantity * unitCost;
  return left <= 0 || value <= 0 ? cost : roundCost(value / left);
}

/** Sale price that keeps the old profit share. Prices from 1000 are rounded to 100. */
export function suggestedPrice(price, oldCost, newCost) {
  const newPrice = (price * newCost) / oldCost;
  return newPrice >= 1000 ? whole(newPrice / 100) * 100 : whole(newPrice);
}
