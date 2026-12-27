// The phone's copy of the shop: downloaded rows, waiting records and the tables for the screens.
import { buildView } from './view.js';
import { emptyTables, withRows } from './tables.js';

/**
 * Creates the copy. `storage` keeps it between openings (see platform/storage.js).
 * `onChange` gets {tables, queue} after every change.
 */
export function createCopy({ storage, onChange }) {
  let serverTables = emptyTables();
  let queue = [];
  let position = { rev: 0, key: '' };
  let person = { userId: null, seesCost: false };

  /** Records of the person who is logged in now. Others wait until their owner logs in again. */
  const mine = () => queue.filter((action) => action.user_id === person.userId);
  const notSent = () => mine().filter((action) => !action.is_sent);

  /** Calculates what the screens show. */
  function refresh() {
    onChange({ tables: buildView(serverTables, mine(), person), queue: notSent() });
  }

  return {
    position: () => position,
    waiting: (count) => notSent().slice(0, count),

    /** Reads everything from the phone's memory. Returns the small saved values. */
    async load() {
      const saved = await storage.load();
      serverTables = withRows(emptyTables(), saved.rows);
      queue = saved.queue.sort((one, two) => one.order - two.order);
      position = saved.values.position ?? position;
      return saved.values;
    },

    /** Sets who is logged in. The rows of another person are removed first. */
    async setPerson(user, savedUserId) {
      person = { userId: user.id, seesCost: user.role === 'owner' || user.can_see_cost };
      if (savedUserId !== user.id) {
        serverTables = emptyTables();
        position = { rev: 0, key: '' };
        await storage.saveRows({}, { clearFirst: true, values: { position, rows_of: user.id } });
      }
      refresh();
    },

    /** Saves a page of rows from the server. The screens change after the last page. */
    async saveRows(rows, { rev, key, reset, isLast }) {
      if (reset) serverTables = emptyTables();
      serverTables = withRows(serverTables, rows);
      position = { rev, key };
      await storage.saveRows(rows, { clearFirst: reset, values: { position } });
      if (!isLast) return;
      // The downloaded rows already contain the sent records, so these are not needed any more.
      const sent = mine().filter((action) => action.is_sent).map((action) => action.op);
      await this.forgetActions(sent);
      refresh();
    },

    /** Puts a new record into the queue. It is saved on the phone before the screen changes. */
    async addAction(action) {
      const order = (queue.at(-1)?.order ?? 0) + 1;
      const owned = { ...action, user_id: person.userId, order };
      await storage.putActions([owned]);
      queue = [...queue, owned];
      refresh();
    },

    /** The server has these records. They stay on the screen until they are downloaded back. */
    async markSent(ops) {
      const sent = new Set(ops);
      queue = queue.map((action) => (sent.has(action.op) ? { ...action, is_sent: true } : action));
      await storage.putActions(queue.filter((action) => sent.has(action.op)));
    },

    /** Removes records from the queue: downloaded back, or refused by the server. */
    async forgetActions(ops) {
      if (ops.length === 0) return;
      const chosen = new Set(ops);
      await storage.removeActions(ops);
      queue = queue.filter((action) => !chosen.has(action.op));
    },

    refresh,
  };
}
