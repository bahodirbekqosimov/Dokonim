// Closing the basket: saves the sale, empties the basket and shows the warnings.
import { nowIso } from '../../core/dates.js';
import { saleBody, saveSale } from '../../core/selling.js';
import { errorText } from '../../core/texts/errors.js';
import { money } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { useBasket } from './use_basket.js';

/** Functions that close the basket. */
export function useCheckout() {
  const { app, nav, t, branch, seesCost, newId, show } = useShop();
  const basket = useBasket();

  /**
   * Saves the sale. `payment` is {customerId, cash, card, due, note}. If goods are sold below their
   * cost, a warning opens, and its "Baribir sotish" button calls this again with `allowLoss`.
   */
  async function close(payment, { allowLoss = false, onDone = () => {} } = {}) {
    const body = saleBody({ id: newId(), time: nowIso(), branchId: branch.id, lines: basket.lines, ...payment });
    const warning = await saveSale(app, body, { seesCost, allowLoss });
    if (warning) {
      nav.open('lossWarning', { lines: warning.lines,
        onAgree: () => close(payment, { allowLoss: true, onDone }) });
      return;
    }
    await basket.clear();
    navigator.vibrate?.(30);
    show(`${t('Sotildi')} · ${money(basket.total, t)}`);
    onDone();
  }

  /** One tap: everything is paid in cash or by card. */
  async function sellNow(method) {
    try {
      await close({ [method]: basket.total });
    } catch (error) {
      if (!error.code) throw error;
      show(errorText(error, t));
    }
  }

  return { close, sellNow };
}
