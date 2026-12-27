// "Are you sure?" before deleting or cancelling something.
import { useState } from 'react';
import { errorText } from '../core/texts/errors.js';
import { useShop } from '../ui/context.jsx';
import { ErrorText, Sheet } from '../ui/Sheet.jsx';

/**
 * Asks and then writes the action. `steps` is how many screens to close afterwards,
 * `work` can be given instead of an action.
 */
export function Confirm({ question, note, action, data, work, steps = 1, button }) {
  const { t, nav, act, show } = useShop();
  const [error, setError] = useState('');
  const run = async () => {
    try {
      if (work) await work();
      else await act(action, data);
      show(t('Bajarildi'));
      nav.back(steps); // also closes the pages about the deleted thing
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
    }
  };
  return (
    <Sheet title={question}>
      {note && <p className="mut">{note}</p>}
      <ErrorText>{error}</ErrorText>
      <div className="twobtn">
        <button className="btn ghost" onClick={() => nav.back()}>{t("Yo'q")}</button>
        <button className="btn nasiya" onClick={run}>{button ?? t('Ha')}</button>
      </div>
    </Sheet>
  );
}
