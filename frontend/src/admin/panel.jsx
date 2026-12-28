// Tools that every page of the panel uses: data from the server, the work of buttons, navigation.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createApi } from '../core/api.js';
import { makeUuid } from '../core/ids.js';
import { errorText } from './texts.js';

const TOKEN = 'dokonim_admin';

/** A new random id. The server refuses to write the same id twice. */
export const newId = () => makeUuid((count) => crypto.getRandomValues(new Uint8Array(count)));

const PanelContext = createContext(null);

/** Gives the pages {api, admin, parts, go, show, memory, enter, leave}, see AdminApp.jsx. */
export const PanelProvider = PanelContext.Provider;
export const usePanel = () => useContext(PanelContext);

/** The login. The token lives until the browser tab is closed, so a reload does not log out. */
export function useLogin(apiUrl) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN));

  /** Keeps a new token, or forgets it. */
  const change = useCallback((next) => {
    if (next) sessionStorage.setItem(TOKEN, next);
    else sessionStorage.removeItem(TOKEN);
    setToken(next);
  }, []);

  const api = useMemo(() => {
    const plain = createApi({ baseUrl: apiUrl, fetch: (...all) => window.fetch(...all),
      tokens: { get: () => ({ access: token }) } });
    /** The same request, but a token that is too old opens the login page. */
    const guarded = (name) => async (...all) => {
      try {
        return await plain[name](...all);
      } catch (error) {
        if (error.status === 401 && token) change(null);
        throw error;
      }
    };
    return { get: guarded('get'), post: guarded('post'), patch: guarded('patch'), remove: guarded('remove') };
  }, [apiUrl, token, change]);

  return { api, token, enter: change, leave: () => change(null) };
}

/** The open page as parts of the address: /admin/shops/ID -> ['shops', 'ID']. "Back" works too. */
export function useAddress() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const go = useCallback((next) => {
    window.history.pushState(null, '', next);
    setPath(next);
    window.scrollTo(0, 0);
  }, []);
  return { parts: path.split('/').filter(Boolean).slice(1), go };
}

/** Data of one address: {data, error, reload}. The last answer is shown while the new one loads. */
export function useLoad(path) {
  const { api, memory } = usePanel();
  const [answer, setAnswer] = useState({ path: null });
  const reload = useCallback(async () => {
    try {
      const data = await api.get(path);
      memory.set(path, data);
      setAnswer({ path, data });
    } catch (error) {
      if (!error.code) throw error;
      setAnswer({ path, data: memory.get(path), error });
    }
  }, [api, memory, path]);
  useEffect(() => { reload(); }, [reload]);
  // Right after a change of the address the state still belongs to the old one.
  const isMine = answer.path === path;
  return { data: isMine ? answer.data : memory.get(path), error: isMine ? answer.error : null, reload };
}

/** A value that stays when the person opens another page and comes back, for example a filter. */
export function useKept(name, first) {
  const { memory } = usePanel();
  const [value, setValue] = useState(memory.get(name) ?? first);
  const keep = (next) => {
    memory.set(name, next);
    setValue(next);
  };
  return [value, keep];
}

/** The work of a button: `run(work)` shows its error and does not start twice at the same time. */
export function useWork() {
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    if (isBusy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (failure) {
      if (!failure.code) throw failure;
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  return { isBusy, error, setError, run };
}
