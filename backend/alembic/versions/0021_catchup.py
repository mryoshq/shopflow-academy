"""Issue #114: students sent to the catch-up session (« rattrapage »), per class."""

from alembic import op
import sqlalchemy as sa

revision = "0021_catchup"
down_revision = "0020_deposit_close"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # A new table: no existing row changes; an empty table means nobody is in catch-up.
    op.create_table(
        "catchup_students",
        sa.Column("cohort_id", sa.Integer(), sa.ForeignKey("cohorts.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("catchup_students")
