# TODO

Estado revisado el 22 de noviembre de 2026. La aplicación tiene implementadas las funciones principales de finanzas, cuentas y administración. Actualizar esta lista conforme se resuelvan los pendientes.

## Cómo retomar en otro chat

Leer `AGENTS.md` y este archivo, consultar `git status --short` y trabajar un paso por chat. Al cerrar cada paso, anotar aquí el resultado, las comprobaciones y lo que falta.

1. **Validación básica hecha.** Pasaron las 99 pruebas de backend en PostgreSQL 15, el build y el ciclo de Alembic `upgrade head` → `check` → `downgrade base` → `upgrade head` en una base vacía. En Chromium pasaron registro, cierre de sesión, login, creación de categoría, ingreso y egreso, y persistencia de ambos movimientos en el resumen. Se usó una base desechable con CAPTCHA desactivado. Quedan 29 errores de lint y falta recorrer carteras personalizadas, metas, recurrentes, notificaciones y administración en el navegador.
2. **Organizar los cambios locales para revisión.** Confirmar el estado del árbol y preparar grupos de commits con sus pruebas y migraciones. Separar la retirada de avatares y los cambios de CI. Revisar Terraform aparte, pues sigue siendo un borrador. El respaldo anterior a las correcciones quedó en `/tmp/finanzas-respaldo.7iFUtA` y puede haber caducado. La validación básica no creó commits.
3. **Corregir `execute_pending` (hecho).** Cada recurrencia se procesa en un punto de guardado que agrupa el movimiento, las asignaciones de cartera, el avance de fecha y la notificación. El endpoint conserva su respuesta y solo contabiliza los movimientos confirmados.
4. **Cerrar los pendientes funcionales y de CI.** Verificación de correo, ejecución de recurrencias sin login, pruebas de frontend y limpieza de lint antes de activarlo en CI. Tratar cada cambio por separado.
5. **Preparar el despliegue manual en AWS y luego Terraform.** Seguir las listas de seguridad y despliegue de este documento.

Revisión del paso 2 en `09840f6`: el índice estaba vacío, con 50 archivos rastreados modificados o eliminados y 30 archivos sin seguimiento. `git diff --check` pasó y el directorio del respaldo sigue presente. No se repitieron las pruebas del paso 1.

Orden propuesto para preparar los commits:

1. Auditoría y notificaciones de seguridad, con migraciones `b7f1c9d2a4e0` y `c3e8a5b71d94`, y pruebas de logs junto con los productores de eventos que cubren.
2. Cuotas y aviso de 429, con los fixtures y pruebas correspondientes. Después, Turnstile en login y registro con sus pruebas y configuración de frontend. Compartir la infraestructura de avisos entre ambos.
3. Política de contraseñas y confirmación de operaciones sensibles, con formularios, clientes API, pruebas y ajustes de contraseñas en los scripts de demo.
4. Cabeceras y configuración de arranque, con pruebas de cabeceras. Revisar aparte la confianza en proxies del Dockerfile antes de aprobar ese cambio.
5. Retirada de avatares con la migración `d5a7e2f9b103` y su aserción de contrato en `test_users.py`. Los cambios de categorías de demo y su ejemplo de documentación forman un grupo aparte.
6. CI en revisión propia, con auditorías informativas y retirada de Jenkins. `ci/Jenkinsfile.trash/Jenkinsfile` es idéntico al Jenkinsfile rastreado en `HEAD`. Terraform queda como borrador para revisión posterior. La documentación de seguridad acompaña los cambios que describe y las instrucciones de agentes y seguimiento pueden ir en un commit propio.

Primer grupo registrado en `b55fc47` (`backend: add security audit events`). La suite de backend de ese grupo pasó en PostgreSQL 15, incluidos los siete casos de auditoría. En el esquema vacío también pasaron `alembic upgrade head`, `alembic check`, `alembic downgrade b7f1c9d2a4e0` y la vuelta a `head`. Queda probar el downgrade del ENUM con filas y preparar los demás commits por fragmentos, empezando por cuotas y Turnstile.

Cuotas y Turnstile quedaron en `ccbc770` y `421b62f`. Pasaron 15 pruebas de cuotas y 26 de CAPTCHA y autenticación en PostgreSQL 15. El build pasó en ambos cortes y lint informó 30 errores en cada uno.

**Paso 2 cerrado.** Los grupos restantes quedaron en `46b3880` (contraseñas y operaciones sensibles), `7f2809f` (cabeceras y arranque), `f06440e` (vigencia de sesión), `b336a33` (avatares), `5e9e15b` (datos de demo) y `6349ec8` (CI). Sobre ese conjunto pasaron las 99 pruebas de PostgreSQL 15, el build y el ciclo de Alembic `upgrade head` → `check` → `downgrade base` → `upgrade head` en una base vacía. Lint informó 29 errores. Quedan en el árbol el cambio de proxies del Dockerfile, el respaldo de Jenkins y el borrador de Terraform. El siguiente paso es el 3.

**Paso 3 cerrado.** En el corte independiente pasaron la prueba de regresión (`python -m pytest ci/test_recurring_transactions.py -q`) y las 100 pruebas de la suite (`python -m pytest ci -q`) en una base desechable de PostgreSQL 15.20. La suite emitió dos avisos de serialización de Pydantic en las pruebas de metas. También pasó `git diff --check`.

## Validación pendiente

- [ ] Recorrer en el navegador carteras personalizadas, metas, recurrentes, notificaciones y administración.
- [ ] Confirmar si existe algún despliegue previo y su estado; los archivos del repositorio por sí solos no lo demuestran.

## Backend

- [x] Implementar la verificación de correo en el registro. El alta se completa al canjear el enlace y elegir nombre y contraseña. Las cuentas existentes conservan su acceso y su estado activo o inactivo.
- [ ] Elegir y aprobar el proveedor de correo antes de conectar un servicio real. Configurar el remitente y el origen HTTPS del frontend, aplicar la migración `67a9df5306ba` y comprobar la entrega de extremo a extremo antes de habilitar nuevas altas en producción.
- [x] Aislar en `execute_pending` los fallos de flush por recurrencia. La prueba en `ci/test_recurring_transactions.py` provoca un fallo de PostgreSQL al actualizar la recurrencia intermedia y comprueba que las dos válidas persisten y avanzan. La fallida conserva su fecha y no deja movimiento. El reintento conserva los IDs de los dos movimientos y devuelve cero ejecuciones nuevas.
- [x] Implementar la tarea de recurrencias automáticas sin login y cierre de metas vencidas. El comando y `POST /recurring-transactions/execute-pending` usan el mismo servicio. PostgreSQL bloquea las recurrencias mientras se confirma el movimiento, sus asignaciones, el avance de fecha y la notificación. Cada invocación procesa hasta una fecha por recurrencia; si quedan fechas atrasadas, las siguientes invocaciones las procesan en orden. Las recurrencias manuales conservan su flujo de confirmación y su aviso al iniciar sesión.
- [ ] Configurar el cron en el entorno desplegado y verificar que se ejecuta con la zona horaria esperada. Siguen pendientes los demás puntos del paso 4.

### Verificación de correo

- `POST /users/register` recibe `{mail}` y acepta la solicitud con `202`. `POST /users/resend-verification` recibe el mismo cuerpo y responde igual para direcciones existentes, desconocidas y pendientes. El registro y el reenvío usan Turnstile cuando está configurado y cuotas públicas por IP. Confirmación y reenvío comparten el límite independiente `RATE_LIMIT_EMAIL_VERIFICATION` (por defecto `10/600`).
- El enlace lleva el token en el fragmento y vence a los 30 minutos. La base guarda su hash. `POST /users/verify-email` recibe `{token, name, password}` y, al responder `201`, crea la cuenta activa y su cartera General y consume el token en la misma transacción. El login conserva su contrato y solo funciona una vez creada la cuenta.
- Los reenvíos exitosos sustituyen el enlace anterior y se espacian al menos un minuto. Si falla la primera entrega, se conserva la solicitud. Si falla un reenvío, el enlace anterior sigue siendo válido hasta su caducidad. El fallo se registra sin dirección ni token. Una solicitud aceptada indica que se puede intentar la entrega, que se realiza después de responder.
- Para pruebas locales, crea un directorio privado y configura `EMAIL_TEST_OUTBOX` con su ruta dentro del entorno donde corre el backend. Configura `EMAIL_VERIFICATION_FRONTEND_ORIGIN` con el origen de la SPA (por defecto `http://localhost:3000`). Tras solicitar el registro, abre el enlace del archivo `.eml` generado. Aplica `alembic upgrade head` antes de usar el flujo con el esquema existente. El buzón local se desactiva con `ENVIRONMENT=production`. Con el transporte sin configurar, el registro y el reenvío responden `503` para todas las direcciones. El login y la confirmación de enlaces ya emitidos siguen disponibles.

**Validación de la verificación.** En PostgreSQL 15.20 desechable pasaron 30 pruebas enfocadas (`python -m pytest ci/test_email_verification.py ci/test_password.py ci/test_captcha.py -o addopts= -q`) y las 111 de la suite (`python -m pytest ci -o addopts= -q`). La suite emitió los dos avisos preexistentes de serialización de Pydantic en metas. En otra base desechable pasaron la actualización, la bajada a la revisión anterior, la vuelta a `head` y `alembic check`. Una cuenta creada antes de la migración pudo iniciar sesión después de aplicarla. Pasaron el build de frontend y `git diff --check`. Vite avisó por el tamaño del bundle. Lint pasó de 29 a 28 errores preexistentes, sin errores nuevos.

En Chromium, con PostgreSQL desechable y el buzón `.eml`, pasaron la solicitud de alta, el rechazo del login previo, el reenvío, el rechazo del enlace sustituido, la confirmación con el enlace nuevo, el rechazo de su reutilización y el login hasta Resumen. Turnstile se desactivó en el recorrido y el minuto de espera para reenviar se simuló en la base de prueba. Las pruebas de integración cubren Turnstile y el límite entre envíos.

### Invocar la tarea programada

Programa un cron externo, por ejemplo cada hora, con el entorno del backend, acceso a PostgreSQL y las migraciones aplicadas. Ejecuta el comando desde `backend/` con el Python del entorno de la aplicación. El proceso usa la fecha local del backend.

```sh
python -m app.scripts.run_scheduled_finances
```

Con Docker Compose, desde la raíz del repositorio:

```sh
docker compose -f docker/docker-compose.yml exec -T backend python -m app.scripts.run_scheduled_finances
```

En cada pasada, la tarea registra las recurrencias automáticas vencidas de cuentas activas y luego evalúa sus metas. También cierra las metas cuyo `end_date` es anterior a hoy para cuentas activas que solo tienen metas vencidas. El cambio de estado y el aviso de cada meta se confirman juntos. El comando registra el total de movimientos y devuelve código 1 si hubo fallos; las ejecuciones confirmadas quedan persistidas y el cron puede reintentar.

**Validación del paso 4 (recurrencias y metas).** En una base desechable de PostgreSQL 15.20 pasaron las 102 pruebas de `python -m pytest ci -q`. La suite conservó los dos avisos de serialización de Pydantic de las pruebas de metas. Las tres pruebas de `python -m pytest ci/test_recurring_transactions.py -q` cubrieron el fallo aislado por recurrencia, la ejecución del comando sin login, la exclusión de confirmaciones manuales, el reintento, el solapamiento con el endpoint y el cierre de metas sin recurrencias. Pasó `git diff --check`.

## Seguridad (ver `docs/SECURITY.md`)

- [ ] Adaptar la CSP al dominio real de la API en AWS y a la configuración final del frontend. `frontend/vercel.json` contiene un host de ejemplo y usa `Content-Security-Policy-Report-Only`, que no bloquea violaciones; probarla y después activarla en el servicio que entregue el frontend.
- [ ] Configurar y verificar las variables de CAPTCHA, cuotas y demás ajustes de seguridad en el despliegue elegido; adaptar las instrucciones de Render/Vercel de `docs/SECURITY.md` a AWS.
- [ ] Probar el downgrade de `c3e8a5b71d94` con filas de prueba que usen los valores nuevos del ENUM y verificar que solo se pierdan las filas previstas. El ciclo con una base vacía ya pasó.
- [ ] Decidir `ALLOWED_HOSTS` para `TrustedHostMiddleware` según los dominios y health checks reales de AWS.
- [ ] Revisar la configuración de proxies e IP del cliente para la arquitectura elegida: no confiar en cabeceras que pueda falsificar el cliente para controles de seguridad.
- [ ] Exponer `Retry-After` mediante CORS para que el frontend pueda mostrar el tiempo de espera cuando la API responda con 429 desde otro origen.
- [ ] Programar la purga de logs (`python -m app.scripts.purge_logs --apply`) y definir su retención.
- [ ] Evaluar sustituir los tokens en `localStorage` por cookies `httpOnly` con `SameSite` y protección CSRF; requiere modificar el flujo de autenticación.
- [x] Usar la misma respuesta de aceptación para las direcciones elegibles, existentes y desconocidas en las solicitudes válidas de registro y reenvío.
- [ ] Evaluar un almacenamiento compartido para límites y cuotas si se usan varios procesos o instancias: actualmente viven en memoria y se reinician con el proceso.

## Frontend

- [ ] Dar una pasada general de diseño y consistencia visual.
- [ ] Revisar la aplicación del branding existente en landing, barra lateral y favicon; ya hay un componente de logo y un favicon, así que verificar antes de plantear uno nuevo.
- [ ] Corregir el desbordamiento de los botones «Nuevo ingreso»/«Nuevo egreso» en pantallas estrechas (~375 px) en `TransactionsView.tsx`.

## Pruebas y CI

- [ ] Añadir pruebas automatizadas de frontend, al menos para login y creación/edición de transacciones. No hay suite Vitest/React Testing Library configurada.
- [x] Ejecutar la suite de backend contra PostgreSQL 15. Pasaron 99 pruebas en una base dedicada. Para repetirla, usar `DATABASE_URL="...finanzas_test" pytest ci -v`; la suite trunca tablas y elimina el esquema, así que debe apuntar a una base desechable.
- [ ] Revisar y corregir los resultados de lint del frontend; el workflow actual lo omite aunque sí ejecuta el build.
- [ ] Revisar los resultados de `pip-audit` y `npm audit`: actualmente son informativos y no bloquean CI.

## Despliegue en AWS

### 1. Manual, para aprender

- [ ] Elegir y documentar una arquitectura de AWS adecuada para frontend, API y PostgreSQL, junto con sus costos estimados, región y límites. Definir dominio y HTTPS.
- [ ] Crear y configurar manualmente la infraestructura y desplegar frontend y backend; gestionar secretos y variables de entorno sin subirlos al repositorio.
- [ ] Configurar base de datos, conectividad, copias de seguridad, migraciones Alembic y recuperación; verificar que el despliegue aplique las migraciones antes de atender tráfico.
- [ ] Configurar CORS, dominios, proxy, health checks, seguridad y observabilidad según la arquitectura elegida.
- [ ] Probar de extremo a extremo autenticación, movimientos, recurrentes, CAPTCHA, límites, exportación y cabeceras. Documentar los pasos y decisiones aprendidos.

### 2. Automatización con Terraform

- [ ] Revisar el contenido existente de `ci/terraform/` y decidir si sirve como punto de partida; actualmente está sin seguimiento en Git.
- [ ] Modelar con Terraform la infraestructura aprendida en el despliegue manual, definiendo entornos, variables, permisos y manejo seguro del estado y secretos.
- [ ] Decidir cómo importar o reemplazar los recursos creados manualmente, revisar el plan y validar que la infraestructura se pueda reproducir sin perder datos.
- [ ] Documentar el flujo de cambios y evaluar automatizar el despliegue de la aplicación; el workflow actual de GitHub Actions no despliega.

## Documentación y presentación

- [ ] Añadir un `.env.example` en la raíz sin secretos y corregir las instrucciones de instalación del README.
- [ ] Completar el README con pruebas, capturas, arquitectura, despliegue y una licencia cuando se haya decidido.

## Funciones futuras

- [ ] Definir el alcance antes de añadir IA: por ejemplo, análisis de gastos, detección de anomalías o captura de movimientos en lenguaje natural.
- [ ] Considerar internacionalización más allá del idioma actual.
- [ ] Decidir cómo recalcular `next_execution` antes de permitir editar tipo, frecuencia o fecha inicial de una recurrencia.
- [ ] Evaluar permitir cambiar el tipo de una regla de cartera; actualmente se elimina y recrea.
- [ ] Decidir si agregar y agrupar notificaciones `RULE_MATCHED` para evitar ruido.

Blockchain se descartó para este proyecto; si se explora, hacerlo por separado y con una necesidad concreta.
