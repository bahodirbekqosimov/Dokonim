"""requests for a new PIN from the login page"""
import sqlalchemy as sa
from alembic import op

revision = '0008'
down_revision = '0007'


def upgrade() -> None:
    """Apply the change."""
    op.create_table('pin_requests',
    sa.Column('account_id', sa.Uuid(), nullable=False),
    sa.Column('asked_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['account_id'], ['accounts.id'], name=op.f('fk_pin_requests_account_id')),
    sa.PrimaryKeyConstraint('account_id', name=op.f('pk_pin_requests'))
    )


def downgrade() -> None:
    """Undo the change."""
    op.drop_table('pin_requests')
