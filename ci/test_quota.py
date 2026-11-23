"""Prueba unitaria de QuotaLimiter, con reloj inyectado para verificar la
ventana deslizante sin esperas reales (mismo patron que test_rate_limit.py)."""
from app.utils.quota import Quota, QuotaLimiter


def _limiter_with_clock(clock, limit=3, window=60):
    return QuotaLimiter(Quota(limit=limit, window_seconds=window), time_func=lambda: clock["t"])


def test_consume_allows_exactly_the_limit():
    clock = {"t": 100.0}
    q = _limiter_with_clock(clock, limit=3)

    assert [q.consume("a") for _ in range(3)] == [None, None, None]

    retry_after = q.consume("a")
    assert retry_after is not None and 0 < retry_after <= 60


def test_window_slides_gradually():
    """No es un cubo que se vacia de golpe: cada hueco se libera 60 s despues
    de haberse usado, no todos a la vez al final de la ventana."""
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=2, window=60)

    q.consume("a")          # t=0
    clock["t"] = 30.0
    q.consume("a")          # t=30
    assert q.consume("a") is not None

    clock["t"] = 61.0       # caduca el hueco de t=0, no el de t=30
    assert q.consume("a") is None
    assert q.consume("a") is not None


def test_retry_after_is_the_real_wait():
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=1, window=60)

    q.consume("a")
    clock["t"] = 20.0
    assert q.consume("a") == 40.0

    clock["t"] = 60.0
    assert q.consume("a") is None


def test_rejection_does_not_consume():
    """Un cliente que reintenta en bucle no debe auto-extenderse el bloqueo:
    si cada rechazo contara, la ventana no se vaciaria nunca."""
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=1, window=60)

    q.consume("a")
    for _ in range(10):
        assert q.consume("a") is not None

    clock["t"] = 61.0
    assert q.consume("a") is None


def test_keys_are_independent():
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=1)

    assert q.consume("a") is None
    assert q.consume("a") is not None
    assert q.consume("b") is None


def test_peek_does_not_consume():
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=1)

    assert q.peek("a") is None
    assert q.peek("a") is None  # seguiria None aunque se llamara mil veces
    assert q.consume("a") is None
    assert q.peek("a") is not None


def test_reset_and_clear():
    clock = {"t": 0.0}
    q = _limiter_with_clock(clock, limit=1)

    q.consume("a")
    q.consume("b")
    q.reset("a")
    assert q.consume("a") is None
    assert q.consume("b") is not None

    q.clear()
    assert q.consume("b") is None
