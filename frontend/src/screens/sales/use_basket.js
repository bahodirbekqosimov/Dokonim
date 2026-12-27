// The open basket of the chosen branch.
import { basketTotal } from '../../core/basket.js';
import { useShop } from '../../ui/context.jsx';

/** Lines and total of the basket, and `save(lines)` to change it. */
export function useBasket() {
  const { app, state, branch } = useShop();
  const lines = state.baskets[branch?.id] ?? [];
  return {
    lines, total: basketTotal(lines),
    save: (newLines) => app.setBasket(branch.id, newLines),
    clear: () => app.setBasket(branch.id, []),
  };
}
