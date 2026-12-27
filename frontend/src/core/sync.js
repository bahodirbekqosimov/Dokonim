// Sends waiting records and downloads news. Works again and again without losing anything:
// a record leaves the queue only after the server has answered about it.
import { ApiError } from './api.js';

const BATCH = 200;

/**
 * Creates the sync. `data` is the phone's copy (see data/copy.js).
 * `onState` gets {isRunning, lastTime, error}; `onRejected` gets the number of refused records.
 */
export function createSync({ api, data, onState, onRejected }) {
  let running = null;
  let runAgain = false;

  /** Sends the queue in parts, oldest first. */
  async function sendQueue() {
    for (let batch = data.waiting(BATCH); batch.length > 0; batch = data.waiting(BATCH)) {
      const actions = batch.map(({ op, action, data: body }) => ({ op, action, data: body }));
      const { results } = await api.post('/sync/push', { actions });
      if (results.length === 0) throw new ApiError(500, 'server');
      const isRefused = (result) => result.status === 'rejected';
      const refused = results.filter(isRefused).map((result) => result.op);
      const saved = results.filter((result) => !isRefused(result)).map((result) => result.op);
      await data.markSent(saved);
      await data.forgetActions(refused);
      if (refused.length > 0) onRejected(refused.length);
    }
  }

  /** Downloads rows that changed since the last time. */
  async function pull() {
    for (let more = true; more;) {
      const { rev, key } = data.position();
      const page = await api.get('/sync/pull', { since: rev, key });
      await data.saveRows(page.rows,
        { rev: page.rev, key: page.key, reset: page.reset, isLast: !page.more });
      more = page.more;
    }
  }

  /** Sends, then downloads. Problems are only written down: the next sync tries again. */
  async function syncOnce() {
    onState({ isRunning: true });
    try {
      await sendQueue();
      await pull();
      onState({ isRunning: false, lastTime: Date.now(), error: null });
    } catch (error) {
      onState({ isRunning: false, error: error.code ?? 'server' });
      if (!(error instanceof ApiError)) throw error;
    }
  }

  /** Starts a sync. A call made while one is running repeats it once more afterwards. */
  function run() {
    if (running) {
      runAgain = true;
      return running;
    }
    const repeat = async () => {
      do {
        runAgain = false;
        await syncOnce();
      } while (runAgain);
    };
    running = repeat().finally(() => { running = null; });
    return running;
  }

  return { run };
}
