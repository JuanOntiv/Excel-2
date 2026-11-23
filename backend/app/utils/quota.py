"""Cuota de peticiones por ventana deslizante, en memoria del proceso.

Complementa a `rate_limit.py` sin mezclarse con el: aquel modela **backoff por
fallos consecutivos** (strikes, escalera de castigos, decaimiento) y solo tiene
sentido en el login; este cuenta **peticiones exitosas** dentro de una ventana,
que es lo que necesitan las cuotas de escritura. Son dos problemas distintos y
fusionarlos romperia la semantica de `register_failure`/`reset`.

Implementacion casera a proposito, en el mismo estilo que `rate_limit.py`: un
`deque` de marcas de tiempo por clave, un unico lock, poda por umbral y
`time_func` inyectable para poder probar el paso del tiempo sin esperas reales.

LIMITACION ACEPTADA: el estado vive en la memoria del proceso. Se pierde cada
vez que Render duerme el servicio y se duplica mientras conviven dos procesos
durante un deploy solapado. Es el mismo compromiso que ya se acepto para el
limitador del login. Si algun dia hay mas de una replica permanente, la
migracion a Redis toca solo `QuotaLimiter`: la interfaz (`consume`, `peek`,
`reset`, `clear`) no cambia.
"""
import time
from collections import deque
from dataclasses import dataclass
from threading import Lock
from typing import Callable, Deque, Optional

# A partir de este numero de claves vivas se podan las que ya no tienen
# ninguna marca dentro de la ventana. Evita que el diccionario crezca sin tope
# cuando el espacio de claves lo elige quien llama (p. ej. una clave por IP).
_PRUNE_THRESHOLD = 4096


@dataclass(frozen=True)
class Quota:
    """`limit` peticiones como maximo en `window_seconds` segundos."""
    limit: int
    window_seconds: int

    def __post_init__(self) -> None:
        if self.limit < 1:
            raise ValueError("limit debe ser >= 1")
        if self.window_seconds < 1:
            raise ValueError("window_seconds debe ser >= 1")


class QuotaLimiter:
    def __init__(self, quota: Quota, time_func: Callable[[], float] = time.monotonic):
        self.quota = quota
        self._time = time_func
        self._hits: dict[str, Deque[float]] = {}
        self._lock = Lock()

    def _live_hits(self, key: str, now: float) -> Deque[float]:
        """Marcas de la clave con las ya salidas de la ventana descartadas.
        Debe llamarse con el lock tomado."""
        hits = self._hits.get(key)
        if hits is None:
            hits = deque()
            self._hits[key] = hits

        cutoff = now - self.quota.window_seconds
        while hits and hits[0] <= cutoff:
            hits.popleft()
        return hits

    def _prune(self, now: float) -> None:
        """Olvida las claves sin ninguna marca vigente. Con el lock tomado."""
        cutoff = now - self.quota.window_seconds
        for key in [k for k, h in self._hits.items() if not h or h[-1] <= cutoff]:
            del self._hits[key]

    def consume(self, key: str) -> Optional[float]:
        """Intenta consumir un hueco de la cuota.

        Devuelve None si habia cupo (y lo consume); si no, devuelve cuantos
        segundos faltan para que se libere el hueco mas antiguo.

        Es una sola operacion bajo un unico lock a proposito: el patron de dos
        pasos (`peek()` y luego `register()`) tiene una carrera entre ambas
        llamadas por la que dos peticiones simultaneas pueden pasar con un solo
        hueco libre.

        Un rechazo **no** consume nada. Es importante: si contara, un cliente
        con reintentos automaticos se extenderia el bloqueo el solo, sin llegar
        nunca a ver la ventana vaciarse.
        """
        now = self._time()
        with self._lock:
            if len(self._hits) >= _PRUNE_THRESHOLD:
                self._prune(now)

            hits = self._live_hits(key, now)
            if len(hits) >= self.quota.limit:
                return max(0.0, hits[0] + self.quota.window_seconds - now)

            hits.append(now)
            return None

    def peek(self, key: str) -> Optional[float]:
        """Como `consume` pero sin consumir. Para diagnostico y tests."""
        now = self._time()
        with self._lock:
            hits = self._live_hits(key, now)
            if len(hits) >= self.quota.limit:
                return max(0.0, hits[0] + self.quota.window_seconds - now)
        return None

    def reset(self, key: str) -> None:
        """Olvida las marcas de una clave."""
        with self._lock:
            self._hits.pop(key, None)

    def clear(self) -> None:
        """Borra TODO el estado (usado sobre todo en tests)."""
        with self._lock:
            self._hits.clear()
