// State of a form: its values, an error text and the "saving now" mark.
import { useEffect, useRef, useState } from 'react';
import { errorText } from '../core/texts/errors.js';
import { useShop } from './context.jsx';

/** Ref for a field that gets the cursor as soon as `isReady` is true, for example after the customer is chosen. */
export function useFocusWhen(isReady) {
  const field = useRef(null);
  useEffect(() => { if (isReady) field.current?.focus(); }, [isReady]);
  return field;
}

/**
 * Creates the state of a form. `set.name(value)` changes one field.
 * `submit(work)` runs an action once and shows its error under the form.
 */
export function useForm(firstValues) {
  const { t, nav } = useShop();
  const [values, setValues] = useState(firstValues);
  const [error, setError] = useState('');
  const [isBusy, setBusy] = useState(false);

  /** Changes some fields and remembers that there is something to lose. */
  function change(fields) {
    setValues((old) => ({ ...old, ...fields }));
    setError('');
    nav.setUnsaved(true);
  }

  const set = Object.fromEntries(Object.keys(firstValues)
    .map((name) => [name, (value) => change({ [name]: value })]));

  /** Runs the work of the main button. A text returned by `check` stops it. */
  async function submit(work, check = () => '') {
    const problem = check(values);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      nav.setUnsaved(false);
      await work(values);
    } catch (failure) {
      if (!failure.code) throw failure;
      nav.setUnsaved(true);
      setError(errorText(failure, t));
    } finally {
      setBusy(false);
    }
  }

  return { values, set, change, error, setError, isBusy, submit };
}
