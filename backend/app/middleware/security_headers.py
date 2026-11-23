"""Cabeceras de seguridad y limite de tamano del cuerpo de la peticion.

Esto es una API JSON, no una web: la mayoria de estas cabeceras no cambian nada
para un cliente que solo hace fetch, pero cierran los casos raros en que una
respuesta se abre directamente en el navegador (el /docs de dev, el XLSX del
export, un enlace pegado en el chat). La CSP que de verdad importa es la del
frontend, porque es donde se ejecuta el JavaScript: ver frontend/vercel.json.
"""
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import settings

# Rutas de documentacion: cargan Swagger/ReDoc desde un CDN y con la CSP de
# API ("default-src 'none'") quedarian en blanco. Solo existen fuera de
# produccion (ver main.py), asi que la excepcion no llega al despliegue.
_DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")

_API_CSP = "default-src 'none'; frame-ancestors 'none'"

_STATIC_HEADERS = {
    # Impide que el navegador adivine el tipo de una respuesta y la ejecute
    # como algo que no es.
    "X-Content-Type-Options": "nosniff",
    # Ninguna respuesta de esta API tiene por que ir dentro de un iframe.
    "X-Frame-Options": "DENY",
    # Que la URL de la API no viaje como Referer a terceros.
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "geolocation=(), camera=(), microphone=(), payment=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    # Las respuestas llevan datos financieros (y el export es un fichero):
    # nada de esto debe quedarse en la cache del navegador o de un proxy.
    "Cache-Control": "no-store",
}


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        # Limite de tamano ANTES de tocar el cuerpo: rechazar por Content-Length
        # evita leer megabytes solo para descartarlos. Un cliente que mienta en
        # la cabecera se lo salta, pero para eso ya no basta con un script de
        # dos lineas, y ningun endpoint de esta API recibe ficheros.
        content_length = request.headers.get("content-length")
        if content_length is not None:
            try:
                if int(content_length) > settings.MAX_REQUEST_BYTES:
                    return JSONResponse(
                        status_code=413,
                        content={"detail": "Request body too large"},
                        headers=_STATIC_HEADERS,
                    )
            except ValueError:
                pass  # Content-Length ilegible: que decida el servidor.

        response = await call_next(request)

        for header, value in _STATIC_HEADERS.items():
            response.headers.setdefault(header, value)

        if not request.url.path.startswith(_DOCS_PATHS):
            response.headers.setdefault("Content-Security-Policy", _API_CSP)

        # HSTS solo en produccion: en local se sirve por HTTP, y un HSTS
        # cacheado por el navegador para localhost rompe otros proyectos que
        # usen el mismo host.
        if settings.IS_PRODUCTION:
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=31536000; includeSubDomains",
            )

        return response
