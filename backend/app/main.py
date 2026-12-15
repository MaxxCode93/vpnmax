from contextlib import asynccontextmanager

from fastapi import FastAPI

from .db import Base, engine
from .routers import account, auth, connection, purchases
from .admin_web import router as admin_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="VPN Max API", version="0.1.0", lifespan=lifespan)

app.include_router(auth.router)
app.include_router(account.router)
app.include_router(connection.router)
app.include_router(purchases.router)
app.include_router(admin_router)


@app.get("/health")
def health():
    return {"status": "ok"}
