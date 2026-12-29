// What a seller may do. The server checks the same rules again; here they only hide buttons.

// The same time as UNDO_TIME on the server, checked by contract/rights.json. A longer one would show
// a button that the server refuses.
const UNDO_TIME = 15 * 60 * 1000;

/** The owner can cancel any record, a seller only their own one within 15 minutes. */
export function canUndo(record, user, sellersCanEdit = false) {
  if (record.is_deleted) return false;
  if (user.role === 'owner' || sellersCanEdit) return true;
  const isFresh = Date.now() - Date.parse(record.created_at) < UNDO_TIME;
  return record.created_by === user.id && isFresh;
}
