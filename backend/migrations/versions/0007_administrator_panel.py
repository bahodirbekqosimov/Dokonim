"""administrator panel: cancelled payments, codes with free days, who did what"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0007'
down_revision = '0006'


def upgrade() -> None:
    """Apply the change."""
    op.add_column('admins', sa.Column('name', sa.String(length=60), server_default='', nullable=False))
    op.add_column('admins', sa.Column('is_main', sa.Boolean(), server_default=sa.text('false'), nullable=False))
    op.add_column('admins', sa.Column('last_login_at', sa.DateTime(timezone=True), nullable=True))
    # Everybody who is an administrator now was made on the server itself, by its owner.
    op.execute("UPDATE admins SET is_main = true")
    op.alter_column('admins', 'is_main', server_default=None)

    op.add_column('shop_payments', sa.Column('method', sa.String(length=10), server_default='cash', nullable=False))
    op.add_column('shop_payments', sa.Column('until_before', sa.Date(), nullable=True))
    op.add_column('shop_payments', sa.Column('cancelled_by', sa.Uuid(), nullable=True))
    op.add_column('shop_payments', sa.Column('cancelled_at', sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(op.f('fk_shop_payments_cancelled_by'), 'shop_payments', 'admins', ['cancelled_by'], ['id'])
    op.create_index(op.f('ix_shop_payments_taken_at'), 'shop_payments', ['taken_at'], unique=False)

    op.add_column('invites', sa.Column('trial_days', sa.Integer(), nullable=True))
    op.add_column('invites', sa.Column('created_by', sa.Uuid(), nullable=True))
    op.add_column('invites', sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True))
    op.create_foreign_key(op.f('fk_invites_created_by'), 'invites', 'admins', ['created_by'], ['id'])

    op.create_table('admin_log',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('admin_id', sa.Uuid(), nullable=False),
    sa.Column('shop_id', sa.Uuid(), nullable=True),
    sa.Column('action', sa.String(length=20), nullable=False),
    sa.Column('details', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
    sa.Column('made_at', sa.DateTime(timezone=True), nullable=False),
    sa.ForeignKeyConstraint(['admin_id'], ['admins.id'], name=op.f('fk_admin_log_admin_id')),
    sa.ForeignKeyConstraint(['shop_id'], ['accounts.id'], name=op.f('fk_admin_log_shop_id')),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_admin_log'))
    )
    op.create_index(op.f('ix_admin_log_made_at'), 'admin_log', ['made_at'], unique=False)


def downgrade() -> None:
    """Undo the change."""
    op.drop_index(op.f('ix_admin_log_made_at'), table_name='admin_log')
    op.drop_table('admin_log')
    op.drop_constraint(op.f('fk_invites_created_by'), 'invites', type_='foreignkey')
    for column in ('deleted_at', 'created_by', 'trial_days'):
        op.drop_column('invites', column)
    op.drop_index(op.f('ix_shop_payments_taken_at'), table_name='shop_payments')
    op.drop_constraint(op.f('fk_shop_payments_cancelled_by'), 'shop_payments', type_='foreignkey')
    for column in ('cancelled_at', 'cancelled_by', 'until_before', 'method'):
        op.drop_column('shop_payments', column)
    for column in ('last_login_at', 'is_main', 'name'):
        op.drop_column('admins', column)
