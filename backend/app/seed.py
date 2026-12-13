"""Crea los planes base. Ejecutar una vez: python -m app.seed"""
from sqlalchemy import select

from .db import Base, SessionLocal, engine
from .models import Plan

PLANS = [
    {"name": "Mensual 30 GB", "days": 30, "traffic_gb": 30, "max_devices": 1, "price_cents": 500},
    {"name": "Mensual 100 GB", "days": 30, "traffic_gb": 100, "max_devices": 2, "price_cents": 900},
    {"name": "Trimestral 300 GB", "days": 90, "traffic_gb": 300, "max_devices": 3, "price_cents": 2400},
]


def main() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        for spec in PLANS:
            if db.scalar(select(Plan).where(Plan.name == spec["name"])):
                continue
            db.add(Plan(**spec))
        db.commit()
    print("planes creados/actualizados")


if __name__ == "__main__":
    main()
