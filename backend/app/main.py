from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import Base, engine
from .routers import account, auth, connection, devices, purchases, web_auth
from .admin_api import router as admin_api_router
from .admin_web import router as admin_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="VPN Max API", version="0.1.0", lifespan=lifespan)

# La web (vpnmax.rhasoft.tech) llama a esta API desde otro origen. Solo se permiten los
# orígenes de WEB_ORIGINS (separados por comas). La app Android no usa CORS.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings().web_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(web_auth.router)
app.include_router(account.router)
app.include_router(devices.router)
app.include_router(connection.router)
app.include_router(purchases.router)
# API JSON del panel para la web (solo cuentas con is_admin) y, aparte, el panel HTML antiguo.
app.include_router(admin_api_router)
app.include_router(admin_router)


@app.get("/health")
def health():
    return {"status": "ok"}
