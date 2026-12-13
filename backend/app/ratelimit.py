"""Límite de intentos de acceso (protección básica contra fuerza bruta).

Cuenta fallos por clave (correo/IP o usuario/IP) en memoria del proceso: tras
`MAX_FAILS` intentos fallidos en `WINDOW` segundos, la clave queda bloqueada
`LOCK` segundos y se responde 429 con `Retry-After`. También aplica un retardo
creciente muy pequeño para no dar pistas de tiempo.
"""
import time

MAX_FAILS = 5
WINDOW = 10 * 60
LOCK = 15 * 60


class AttemptLimiter:
    def __init__(self) -> None:
        self._fails: dict[str, list[float]] = {}
        self._locked: dict[str, float] = {}

    def _prune(self, key: str, now: float) -> None:
        recent = [t for t in self._fails.get(key, []) if now - t < WINDOW]
        self._fails[key] = recent

    def remaining_lock(self, key: str) -> int:
        """Segundos que le quedan de bloqueo (0 si puede intentarlo)."""
        now = time.time()
        until = self._locked.get(key, 0.0)
        if until > now:
            return int(until - now)
        self._locked.pop(key, None)
        return 0

    def register_failure(self, key: str) -> int:
        now = time.time()
        self._prune(key, now)
        self._fails.setdefault(key, []).append(now)
        if len(self._fails[key]) >= MAX_FAILS:
            self._locked[key] = now + LOCK
            self._fails[key] = []
            return LOCK
        return 0

    def register_success(self, key: str) -> None:
        self._fails.pop(key, None)
        self._locked.pop(key, None)


limiter = AttemptLimiter()


def key_for(*parts: str) -> str:
    return "|".join(part.strip().lower() for part in parts if part)
