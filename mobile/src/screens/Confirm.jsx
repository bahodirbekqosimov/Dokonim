// "Are you sure?" before deleting or cancelling something.
import { useState } from '@lynx-js/react';
import { errorText } from 'core/texts/errors.js';
import { useShop } from '../ui/context.jsx';
import { ErrorText, Sheet } from '../ui/Sheet.jsx';
import { Tap } from '../ui/Tap.jsx';

/**
 * Asks and then writes the action. `steps` is how many screens to close afterwards,
 * `work` can be given instead of an action.
 */
export function Confirm({ question, note, action, data, work, steps = 1, button }) {
  const { app, t, nav, act, show } = useShop();
  const [error, setError] = useState('');
  const run = async () => {
    try {
      if (work) await work();
      else await act(action, data);
      show(t('Bajarildi'));
      // Also closes the pages about the deleted thing. After a logout all of them are closed already, and one
      // more step back would leave the app.
      if (app.store.get().session) nav.back(steps);
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure, t));
    }
  };
  return (
    <Sheet title={question}>
      {note && <text className="p mut">{note}</text>}
      <ErrorText>{error}</ErrorText>
      <view className="twobtn">
        <Tap className="btn ghost" onTap={() => nav.back()}><text>{t("Yo'q")}</text></Tap>
        <Tap className="btn nasiya" onTap={run}><text>{button ?? t('Ha')}</text></Tap>
      </view>
    </Sheet>
  );
}
