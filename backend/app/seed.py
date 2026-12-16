"""Crea/actualiza los planes de venta y migra columnas nuevas.

Ejecutar: python -m app.seed
Idempotente: se puede lanzar tras cada despliegue.
"""
from sqlalchemy import select, text

from .db import Base, SessionLocal, engine
from .models import Plan, Subscription

# Precios en pesos cubanos (CUP), pago manual.
PLANS = [
    {"name": "1 GB mensual", "days": 30, "traffic_gb": 1, "max_devices": 1, "price_cup": 500},
    {"name": "3 GB mensual", "days": 30, "traffic_gb": 3, "max_devices": 1, "price_cup": 700},
    {"name": "5 GB mensual", "days": 30, "traffic_gb": 5, "max_devices": 1, "price_cup": 1000},
]

# Nombres del seeding anterior (30/100/300 GB): se retiran si nadie los usa.
LEGACY_PLANS = ["Mensual 30 GB", "Mensual 100 GB", "Trimestral 300 GB"]

MIGRATIONS = [
    "ALTER TABLE plans ADD COLUMN IF NOT EXISTS price_cup INT NOT NULL DEFAULT 0",
    "ALTER TABLE plans DROP COLUMN IF EXISTS price_cents",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS traffic_gb INT NOT NULL DEFAULT 0",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS traffic_used_bytes BIGINT NOT NULL DEFAULT 0",
    "ALTER TABLE devices ADD COLUMN IF NOT EXISTS wg_private_key VARCHAR(90)",
    "ALTER TABLE devices ADD COLUMN IF NOT EXISTS wg_public_key VARCHAR(90)",
    "ALTER TABLE devices ADD COLUMN IF NOT EXISTS wg_ip VARCHAR(20)",
    "ALTER TABLE devices ADD COLUMN IF NOT EXISTS ikev2_user VARCHAR(40)",
    "ALTER TABLE devices ADD COLUMN IF NOT EXISTS ikev2_password VARCHAR(64)",
    "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS unlimited BOOLEAN NOT NULL DEFAULT FALSE",
    # Rol admin de la web (B4): las cuentas existentes quedan como clientes normales.
    "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin BOOLEAN NOT NULL DEFAULT FALSE",
]


def migrate() -> None:
    with engine.begin() as conn:
        for statement in MIGRATIONS:
            try:
                conn.execute(text(statement))
            except Exception as exc:  # columna ya migrada / motor sin soporte
                print(f"aviso: {statement} -> {exc}")


def main() -> None:
    Base.metadata.create_all(bind=engine)
    migrate()

    with SessionLocal() as db:
        for spec in PLANS:
            row = db.scalar(select(Plan).where(Plan.name == spec["name"]))
            if row is None:
                db.add(Plan(**spec))
                continue
            row.days = spec["days"]
            row.traffic_gb = spec["traffic_gb"]
            row.max_devices = spec["max_devices"]
            row.price_cup = spec["price_cup"]
            row.is_active = True

        for name in LEGACY_PLANS:
            row = db.scalar(select(Plan).where(Plan.name == name))
            if row is None:
                continue
            used = db.scalar(select(Subscription).where(Subscription.plan_id == row.id))
            if used is None:
                db.delete(row)

        db.commit()

        rows = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
        for row in rows:
            print(f"#{row.id} {row.name}: {row.traffic_gb} GB / {row.days} días / "
                  f"{row.price_cup} CUP / {row.max_devices} dispositivo(s)")


if __name__ == "__main__":
    main()
