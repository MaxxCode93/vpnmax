from sqlalchemy.orm import Session

from .models import AuditLog


def log_action(db: Session, action: str, target: str = "", detail: str = "", actor: str = "admin") -> None:
    """Anota una acción. Se confirma junto con el resto de la transacción del llamador."""
    db.add(AuditLog(actor=actor[:60], action=action[:40], target=target[:190], detail=detail[:400]))
