// The basket is sold in monthly parts.
import { saleBody } from '../../core/selling.js';
import { useShop } from '../../ui/context.jsx';
import { PlanForm } from '../customers/PlanForm.jsx';
import { useBasket } from './use_basket.js';

/** The instalment form filled from the basket. The basket becomes empty after saving. */
export function PlanCheckout({ lines, total }) {
  const { branch } = useShop();
  const { clear } = useBasket();
  const { lines: bodyLines } = saleBody({ branchId: branch.id, lines });
  return <PlanForm lines={bodyLines} total={total} onSaved={clear} />;
}
