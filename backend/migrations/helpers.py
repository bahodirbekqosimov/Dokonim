"""Shared steps for migrations."""
from alembic import op

CREATE_FUNCTION = """
CREATE OR REPLACE FUNCTION refuse_delete() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Rows of % are never deleted, use is_deleted', TG_TABLE_NAME;
END
$$ LANGUAGE plpgsql
"""


def protect_from_delete(*tables: str) -> None:
    """Make the database itself refuse DELETE on shop tables."""
    op.execute(CREATE_FUNCTION)
    for table in tables:
        op.execute(f"CREATE TRIGGER no_delete BEFORE DELETE ON {table} "
                   "FOR EACH ROW EXECUTE FUNCTION refuse_delete()")
