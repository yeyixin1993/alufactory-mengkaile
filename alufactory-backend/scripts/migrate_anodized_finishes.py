"""One-shot migration: activate pink anodizing and backfill anodized matte/gloss finishes.

Run on the production host after pulling the backend changes:

    cd /home/alufactory/alufactory-mengkaile/alufactory-backend
    sudo -u root venv/bin/python scripts/migrate_anodized_finishes.py

The idempotent in-app seed already backfills finishes on restart, but this script
also upgrades the previously-pending ``pink`` seed to a confirmed anodized color
(which the restart-only seed deliberately does not force when a row is owner-managed),
and prints the resulting anodized colors for verification.
"""
import os
import sys

from dotenv import load_dotenv

# ProductionConfig connects to MySQL unless DATABASE_URL points at the SQLite file.
load_dotenv()
os.environ.setdefault('DATABASE_URL', 'sqlite:///alufactory.db')

from app import create_app  # noqa: E402
from app.models.user import db  # noqa: E402
from app.profile_colors import (  # noqa: E402
    ProfileColor, ensure_profile_colors_schema, _default_finishes, _default_ends, _default_lengths,
)

ANODIZED_GLOSS = ['black', 'british_grey', 'anodized_coffee', 'apple_gold', 'lime_gold',
                  'green', 'sky_blue', 'orange', 'purple', 'pink', 'red', 'silver']


def main():
    app = create_app()
    with app.app_context():
        ensure_profile_colors_schema()
        # 1. Activate pink: anodized + colored ends + 1500mm + matte/gloss.
        pink = db.session.get(ProfileColor, 'pink')
        if pink is not None:
            pink.allowed_processes = ['anodized']
            pink.allowed_cut_ends = {'anodized': ['colored']}
            pink.max_length_mm_by_process = {'anodized': 1500}
            pink.anodized_finishes = ['matte', 'gloss']
            pink.mapping_status = 'confirmed'
            pink.active = True
        # 2. Backfill finishes for every anodized color missing them.
        for row in ProfileColor.query.all():
            if 'anodized' in (row.allowed_processes or []) and not row.anodized_finishes:
                row.anodized_finishes = _default_finishes(row.id, row.allowed_processes or [])
        db.session.commit()

        # 3. Report.
        print('=== 阳极氧化颜色（含哑光/亮光） ===')
        for row in sorted(ProfileColor.query.all(), key=lambda r: r.sort_order):
            if 'anodized' not in (row.allowed_processes or []):
                continue
            finishes = row.anodized_finishes or ['matte']
            gloss = row.gloss_surcharge or 0
            print(f"{row.id:20s} {row.name.get('cn', row.id):12s} "
                  f"finishes={','.join(finishes)} 亮光加价={gloss}元/米 "
                  f"status={row.mapping_status} active={row.active}")
    print('迁移完成。')


if __name__ == '__main__':
    main()
