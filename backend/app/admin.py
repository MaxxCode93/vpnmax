"""Administración manual de VPN Max (pago y alta manuales).

Uso, en el VPS (instalación nativa):

    cd /opt/vpnmax/backend
    sudo -u vpnmax .venv/bin/python -m app.admin list
    sudo -u vpnmax .venv/bin/python -m app.admin show  usuario@correo.com
    sudo -u vpnmax .venv/bin/python -m app.admin grant usuario@correo.com "1 GB"
    sudo -u vpnmax .venv/bin/python -m app.admin grant usuario@correo.com "1 GB" --no-stack
    sudo -u vpnmax .venv/bin/python -m app.admin extend usuario@correo.com 30
    sudo -u vpnmax .venv/bin/python -m app.admin cut   usuario@correo.com
    sudo -u vpnmax .venv/bin/python -m app.admin admin usuario@correo.com   # rol admin de la web

`grant` aplica la regla acordada: si el usuario ya tiene plan activo, SUMA los
GB y los días al existente; con --no-stack crea uno nuevo desde cero.
"""
import argparse
import sys
from datetime import datetime

from sqlalchemy import func, select

from .db import SessionLocal
from .models import Plan, Subscription, User
from .subscriptions import active_subscription, cut, extend, grant, set_unlimited, summary


def _user(db, email: str) -> User:
    user = db.scalar(select(User).where(User.email == email.strip().lower()))
    if user is None:
        sys.exit(f"No existe el usuario {email}. Regístralo primero en la app.")
    return user


def _plan(db, ref: str) -> Plan:
    """Busca el plan por id o por nombre (sin distinguir mayúsculas)."""
    if ref.isdigit():
        plan = db.get(Plan, int(ref))
        if plan is not None:
            return plan
    needle = ref.strip().lower()
    rows = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
    for plan in rows:
        if needle in plan.name.lower():
            return plan
    disponibles = ", ".join(f"#{p.id} {p.name}" for p in rows)
    sys.exit(f"Plan no encontrado: {ref}. Disponibles: {disponibles}")


def cmd_list(db) -> None:
    rows = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
    print("Planes:")
    for p in rows:
        print(f"  #{p.id} {p.name}: {p.traffic_gb} GB / {p.days} días / {p.price_cup} CUP")

    users = db.scalar(select(func.count()).select_from(User)) or 0
    subs = db.scalar(select(func.count()).select_from(Subscription)) or 0
    print(f"\nUsuarios: {users} · suscripciones: {subs}")


def cmd_show(db, email: str) -> None:
    user = _user(db, email)
    sub = active_subscription(db, user)
    if sub is None:
        print(f"{user.email}: sin plan activo")
        return
    plan = db.get(Plan, sub.plan_id)
    data = summary(sub)
    print(f"{user.email}: {plan.name if plan else '?'} · {data['traffic_gb']} GB · "
          f"usado {data['used_gb']} GB · restante {data['remaining_gb']} GB · vence {data['expires_at']}")


def cmd_grant(db, email: str, plan_ref: str, stack: bool) -> None:
    user = _user(db, email)
    plan = _plan(db, plan_ref)
    if not stack:
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False
            db.commit()
    sub = grant(db, user, plan)
    data = summary(sub)
    print(f"OK {user.email} += {plan.name} ({plan.price_cup} CUP). "
          f"Total {data['traffic_gb']} GB, vence {data['expires_at']}")


def cmd_extend(db, email: str, days: int) -> None:
    user = _user(db, email)
    sub = extend(db, user, days)
    print(f"OK {user.email}: vence ahora {sub.expires_at.isoformat()}")


def cmd_unlimited(db, email: str, quitar: bool) -> None:
    user = _user(db, email)
    sub = set_unlimited(db, user, not quitar)
    estado = "ILIMITADO (sin cuota ni vencimiento)" if sub.unlimited else "plan normal"
    print(f"OK {user.email}: {estado}")


def cmd_cut(db, email: str) -> None:
    user = _user(db, email)
    if cut(db, user) is None:
        print(f"{user.email}: no tenía plan activo")
    else:
        print(f"OK {user.email}: acceso cortado")


def cmd_admin(db, email: str, quitar: bool) -> None:
    """Da o quita el rol admin (el que abre el módulo admin de la web)."""
    user = _user(db, email)
    user.is_admin = not quitar
    db.commit()
    print(f"OK {user.email}: {'admin' if user.is_admin else 'cuenta normal'}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="app.admin", description="Administración manual de VPN Max")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("list", help="planes y totales")
    p_show = sub.add_parser("show", help="estado de un usuario")
    p_show.add_argument("email")
    p_grant = sub.add_parser("grant", help="activar/acumular un plan")
    p_grant.add_argument("email")
    p_grant.add_argument("plan", help="id o parte del nombre, p. ej. '1 GB'")
    p_grant.add_argument("--no-stack", action="store_true", help="no sumar al plan activo")
    p_extend = sub.add_parser("extend", help="sumar días")
    p_extend.add_argument("email")
    p_extend.add_argument("days", type=int)
    p_unl = sub.add_parser("unlimited", help="plan ilimitado sin vencimiento")
    p_unl.add_argument("email")
    p_unl.add_argument("--quitar", action="store_true", help="volver a plan normal")
    p_cut = sub.add_parser("cut", help="cortar el acceso")
    p_cut.add_argument("email")
    p_admin = sub.add_parser("admin", help="dar el rol admin de la web")
    p_admin.add_argument("email")
    p_admin.add_argument("--quitar", action="store_true", help="quitar el rol admin")

    args = parser.parse_args()
    with SessionLocal() as db:
        if args.cmd == "list":
            cmd_list(db)
        elif args.cmd == "show":
            cmd_show(db, args.email)
        elif args.cmd == "grant":
            cmd_grant(db, args.email, args.plan, not args.no_stack)
        elif args.cmd == "extend":
            cmd_extend(db, args.email, args.days)
        elif args.cmd == "unlimited":
            cmd_unlimited(db, args.email, args.quitar)
        elif args.cmd == "cut":
            cmd_cut(db, args.email)
        elif args.cmd == "admin":
            cmd_admin(db, args.email, args.quitar)


if __name__ == "__main__":
    main()
