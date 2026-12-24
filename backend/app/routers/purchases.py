from pathlib import Path
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import AdminWhatsapp, PaymentAccount, PaymentSettings, PurchaseRequest, User
from ..purchases import PurchaseError, cancel_request, create_request
from ..schemas import (
    AdminWhatsappOut,
    PaymentAccountOut,
    PaymentOptionsOut,
    PurchaseIn,
    PurchaseOut,
)
from .account import current_user, purchase_out

router = APIRouter(prefix="/purchases", tags=["purchases"])


def _get_payment_settings(db: Session) -> PaymentSettings:
    row = db.get(PaymentSettings, 1)
    if row is None:
        row = PaymentSettings(id=1, proof_method_enabled=True, whatsapp_method_enabled=True)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
MAX_PROOF_BYTES = 5 * 1024 * 1024  # 5 MB


def _detect_image_ext(data: bytes, content_type: str | None) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "webp"
    if content_type and content_type.lower() in ALLOWED_IMAGE_TYPES:
        return None  # magic bytes did not match
    return None


@router.get("/payment-options", response_model=PaymentOptionsOut)
def payment_options(user: User = Depends(current_user), db: Session = Depends(get_db)):
    accounts = db.scalars(
        select(PaymentAccount)
        .where(PaymentAccount.is_active.is_(True))
        .order_by(PaymentAccount.method, PaymentAccount.id)
    ).all()
    whatsapps = db.scalars(
        select(AdminWhatsapp)
        .where(AdminWhatsapp.is_active.is_(True))
        .order_by(AdminWhatsapp.id)
    ).all()
    cfg = _get_payment_settings(db)
    return PaymentOptionsOut(
        proof_method_enabled=bool(cfg.proof_method_enabled),
        whatsapp_method_enabled=bool(cfg.whatsapp_method_enabled),
        accounts=[
            PaymentAccountOut(
                id=a.id,
                method=a.method,
                label=a.label,
                account_number=a.account_number,
                holder_name=a.holder_name,
                instructions=a.instructions,
            )
            for a in accounts
        ],
        whatsapp_admins=[
            AdminWhatsappOut(id=w.id, name=w.name, phone=w.phone)
            for w in whatsapps
        ],
    )


@router.post("", response_model=PurchaseOut, status_code=201)
def create(payload: PurchaseIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        req = create_request(db, user, payload.plan_id, payload.contact, payload.note)
    except PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return purchase_out(req)


@router.post("/web", response_model=PurchaseOut, status_code=201)
async def create_web_with_proof(
    plan_id: int = Form(...),
    payment_method: str = Form(...),
    payment_ref: str = Form(...),
    contact: str | None = Form(None),
    note: str | None = Form(None),
    proof: UploadFile = File(...),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    cfg = _get_payment_settings(db)
    if not cfg.proof_method_enabled:
        raise HTTPException(
            status_code=403,
            detail="El método de pago con comprobante está deshabilitado temporalmente.",
        )
    ref_clean = " ".join((payment_ref or "").split())
    if len(ref_clean) < 3:
        raise HTTPException(
            status_code=400,
            detail="Escribe la referencia de la transferencia o el número desde el que enviaste el saldo.",
        )

    raw = await proof.read(MAX_PROOF_BYTES + 1)
    if not raw:
        raise HTTPException(status_code=400, detail="Debes adjuntar la captura del SMS de confirmación.")
    if len(raw) > MAX_PROOF_BYTES:
        raise HTTPException(status_code=400, detail="La captura supera el límite de 5 MB.")

    ext = _detect_image_ext(raw, proof.content_type)
    if ext is None:
        raise HTTPException(
            status_code=400,
            detail="Formato de imagen no válido. Usa una captura JPG, PNG o WEBP.",
        )

    upload_dir = Path(settings().proof_upload_dir)
    upload_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}.{ext}"
    file_path = upload_dir / filename
    file_path.write_bytes(raw)

    try:
        req = create_request(
            db,
            user,
            plan_id,
            contact,
            note,
            payment_method=payment_method,
            payment_ref=ref_clean,
            proof_filename=filename,
        )
    except PurchaseError as exc:
        file_path.unlink(missing_ok=True)
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return purchase_out(req)


@router.get("/{request_id}/proof")
def get_proof(request_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    req = db.get(PurchaseRequest, request_id)
    if req is None or not req.proof_filename:
        raise HTTPException(status_code=404, detail="Comprobante no encontrado")
    if req.user_id != user.id and not user.is_admin:
        raise HTTPException(status_code=403, detail="No autorizado")

    file_path = Path(settings().proof_upload_dir) / Path(req.proof_filename).name
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Archivo de captura no disponible")
    return FileResponse(
        file_path,
        headers={
            "Cache-Control": "private, max-age=300",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.get("", response_model=list[PurchaseOut])
def mine(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(PurchaseRequest)
        .where(PurchaseRequest.user_id == user.id)
        .order_by(PurchaseRequest.id.desc())
        .limit(20)
    ).all()
    return [purchase_out(r) for r in rows]


@router.delete("/{request_id}", response_model=PurchaseOut)
def cancel(request_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    try:
        req = cancel_request(db, user, request_id)
    except PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return purchase_out(req)
