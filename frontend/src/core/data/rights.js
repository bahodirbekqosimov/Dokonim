// What a seller may do. The server checks the same rules again; here they only hide buttons.

const UNDO_TIME = 60 * 60 * 1000;

/** The owner can cancel any record, a seller only their own one within an hour. */
export function canUndo(record, user, sellersCanEdit = false) {
  if (record.is_deleted) return false;
  if (user.role === 'owner' || sellersCanEdit) return true;
  const isFresh = Date.now() - Date.parse(record.created_at) < UNDO_TIME;
  return record.created_by === user.id && isFresh;
}
