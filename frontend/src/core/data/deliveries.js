// Prices of deliveries and offers to change the sale price.
import { suggestedPrice, whole } from '../rules/money.js';

/**
 * Offers new sale prices for goods whose cost has changed. `before` and `after` are the items
 * tables before and after the delivery: [{item_id, name, price, suggested}].
 */
export function priceIdeas(before, after, itemIds) {
  const ideas = [];
  for (const id of new Set(itemIds)) {
    const [old, item] = [before.get(id), after.get(id)];
    if (!old?.cost || !item?.cost || !item.price || whole(old.cost) === whole(item.cost)) continue;
    const suggested = suggestedPrice(item.price, old.cost, item.cost);
    if (suggested !== item.price) ideas.push({ item_id: id, name: item.name, price: item.price, suggested });
  }
  return ideas;
}
