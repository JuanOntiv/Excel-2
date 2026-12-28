# TODO

Estado revisado el 23 de diciembre de 2026. Las funciones principales están implementadas y probadas; quedan la comprobación de producción, el despliegue definitivo y la presentación. Actualizar esta lista conforme se resuelvan los pendientes.

## Cómo retomar en otro chat

Leer `CLAUDE.md`, `AGENTS.md` y esta sección, consultar `git status --short` y trabajar un paso por chat. Al cerrar cada paso, anotar aquí el resultado, las comprobaciones y lo que falta.

**Punto de partida.** La rama `fix/fechas-locales` contiene fechas locales, dependencias, zona horaria, auditorías obligatorias y retirada de código muerto. El CI pasó completo en `5b4509b`. Se fusionó en `main` con el PR #8. En el árbol quedan a propósito, sin commitear, `ci/terraform/` y `ci/Jenkinsfile.trash/`.

> **Decisión del 23 de diciembre de 2026.** El despliegue actual se ignora y se borrará; no hay que conciliar su base. Se hará un despliegue temporal en AWS solo para probar. El destino final es Vercel (frontend), Render (backend) y Neon (PostgreSQL), con cuentas o servicios nuevos y sin perder la facilidad de pasar a AWS. Hasta borrar el actual, fusionar en `main` todavía lo actualiza.

1. **`fix/fechas-locales` fusionada** en `main` (PR #8).
2. **Backend portable: hecho el 23 de diciembre (`ebb3097`).** `backend/start.sh` migra y arranca Uvicorn en `PORT`; la imagen apaga `create_all()`; se aceptan URLs `postgres://` y contraseñas codificadas; el pool descarta conexiones cerradas; CORS solo permite localhost por defecto. Variables en `docs/SECURITY.md`.
3. **Imagen probada en local** como en producción: base PostgreSQL 15 vacía, sin volúmenes, `ENVIRONMENT=production` y `PORT` propio. Pasaron las 159 pruebas de backend, `alembic check`, CORS y parada limpia. Quedan para cuando exista cada servicio: `FORWARDED_ALLOW_IPS`, el host `TU-API` de la CSP y la conexión real con Neon.
4. **Desplegar temporalmente en AWS** siguiendo [`docs/AWS.md`](AWS.md) (EC2 con Caddy y RDS, en dos subdominios propios), primero a mano y con alerta de presupuesto. Probar de extremo a extremo, documentar y destruir los recursos.
5. **Desplegar en Neon, Render y Vercel**: variables, Resend, CAPTCHA, cron de `run_scheduled_finances` y purga de logs. Comprobar todo antes de borrar el despliegue viejo.
6. **Terraform, solo si compensa.** `ci/terraform/` es un ejemplo básico; decidir también sobre `ci/Jenkinsfile.trash/`, `backend/app/db/dba.py.bak` y `docs/Jenkins.md`.
7. **Pasada de diseño y README.** **Diseño: hecho el 25 de diciembre** en la rama `feat/rediseno`, sin fusionar ni publicar. Toda la app usa el diseño aprobado (spec y plan en `docs/superpowers/`) y el inicio responde «¿cuánto puedo gastar?». Se recorrió en Chromium con PostgreSQL y buzón desechables: claro y oscuro a 375, 768 y 1366 px, cuenta vacía y más de 1200 movimientos, sin desborde horizontal ni errores en consola. Falta probar en un teléfono real y en Firefox o Safari, y revisar los pendientes de «Frontend». **Sigue pendiente el README**: capturas, arquitectura, pruebas y licencia.

**Para repetir la validación.** Usar siempre PostgreSQL desechable en otro puerto: la suite trunca tablas. Backend: `DATABASE_URL=... pytest ci`. Frontend: `npm test`, `npm run lint` y `npm run build`. Los recorridos de navegador se hicieron con scripts temporales de Playwright que no están en el repositorio; convertirlos en pruebas permanentes queda como mejora opcional.

## Historial de pasos anteriores

Registro de lo hecho entre el 22 y el 28 de noviembre de 2026. No son tareas pendientes.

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

## Recuperación de cuentas

- [x] Administración solicita el enlace con su contraseña mediante `POST /users/{id}/account-recovery`. Este endpoint sustituye al restablecimiento directo. La solicitud admite cuentas de administrador y cuentas inactivas con correo verificado durante el registro.
- [x] El titular elige la contraseña desde `/recover-account`. El canje es de un solo uso, vence a los 30 minutos, revoca las sesiones y limpia el bloqueo temporal por intentos fallidos. La cuenta inactiva sigue inactiva. Cambiar el correo desde el perfil invalida la verificación y el enlace pendiente.
- [x] Aplicar `81f04fd10c77` en la base local de Docker Compose. El 6 de diciembre de 2026 se aplicaron también las migraciones anteriores pendientes y `alembic current` confirmó `81f04fd10c77 (head)`.
- [ ] Aplicar las migraciones en el entorno desplegado cuando exista, probar el flujo de recuperación en navegador y comprobar la entrega real de correo. Las cuentas de prueba existentes deben registrarse con un correo verificado para probar la recuperación. Para un administrador, promover la cuenta ya verificada mediante `seed_admin`.

**Validación.** En PostgreSQL 15 desechable pasaron 76 pruebas enfocadas y las 139 de la suite completa, con cinco avisos preexistentes de serialización de metas. Se comprobó la migración desde la revisión anterior, `alembic check`, la reversión y la vuelta a `head` con una cuenta de prueba preexistente. Pasaron el build de frontend y `git diff --check`. Lint informó 27 errores preexistentes, frente a 28 antes del cambio.

## Validación pendiente

- [x] Notificaciones: se añadieron avisos de fallos automáticos (uno por recurrencia y fecha, incluso tras leer o descartar), reactivación, cierre de todas las sesiones y creación, edición y eliminación de movimientos. La ejecución automática conserva un único aviso de éxito; las ediciones sin cambios y reactivaciones repetidas no generan avisos. Pasaron las siete pruebas enfocadas, la suite de backend en PostgreSQL 15 desechable y `alembic upgrade head` → `check` → `downgrade base`. El build pasó en una imagen temporal; lint mantiene 28 errores previos. Falta verificar los flujos en navegador.

- [x] Verificación funcional solicitada el 28 de noviembre de 2026: se acordó que las metas abiertas muestren aviso persistente y permitan cerrar o mantener abierta; las recurrencias manuales se atiendan fecha por fecha con opción de omitir; se notifiquen fallos automáticos, reactivación, cierre de sesiones y altas, ediciones y eliminaciones de movimientos; y administración solicite un enlace de recuperación de un solo uso para el titular, también en cuentas bloqueadas y de administradores. Se conserva por ahora el endpoint de borrado físico. Verificado en navegador el 23 de diciembre, salvo el aviso de fallo automático, que cubren las pruebas de backend.
- [x] Se preparó la resolución individual de recurrencias manuales con fecha esperada y opción de omitir. En PostgreSQL 15 desechable recién creado y verificado vacío pasaron las cuatro pruebas de recurrencias y las 126 pruebas de la suite, con dos avisos preexistentes de serialización de metas. En una imagen temporal del frontend pasó el build; lint informó 28 errores, igual que el recuento previo, sin errores en los archivos modificados para recurrencias. Pasaron la compilación sintáctica Python y `git diff --check`. Flujo y vista móvil comprobados en navegador el 23 de diciembre.
- [x] Metas: el aviso permanece visible mientras se cumpla el objetivo o se rebase el límite; se puede cerrar la meta o dejarla abierta. Al vencer, se mantiene el cierre automático. Pasaron 14 pruebas enfocadas de metas y recurrencias y las 129 pruebas de backend en PostgreSQL desechable, además del build; lint mantiene 28 errores previos. Flujo comprobado en navegador el 23 de diciembre.
- [x] Recorrer en el navegador carteras personalizadas, metas, recurrentes, notificaciones y administración. El 23 de diciembre de 2026 pasaron cinco recorridos en Chromium con PostgreSQL y buzón desechables: carteras y reglas por palabra clave; metas (aviso persistente, edición y cierre); recurrentes (ejecución automática, omitir, confirmar y pausar) y su campana; registro, recuperación, desactivación y reactivación de cuentas; y ocho pantallas a 375 px sin desbordes. No cubrieron los demás tipos de regla, el aviso de fallo automático ni la entrega real de correo.
- [x] Corregir fechas desplazadas un día: por la tarde en México los movimientos nuevos proponían el día siguiente (UTC), la tabla de recurrentes mostraba el día anterior y la edición de metas dejaba las fechas vacías. Los movimientos ya guardados no se modifican. Pruebas en `frontend/tests/dates.test.tsx`.
- [x] Fijar la zona horaria del backend: `APP_TIMEZONE` (por defecto `America/Mexico_City`) se aplica a todo el proceso, también a los scripts. Los registros creados antes por un contenedor en UTC conservan su hora desplazada.
- [x] Confirmar si existe algún despliegue previo: hay frontend en Vercel y backend en Render, y ambos sirven el código del PR #7. Falta comprobar el esquema de su base (paso 1 de «Cómo retomar»).

## Backend

- [x] Documentar la [estrategia de caché](CACHE.md) para Zustand, PostgreSQL y el posible piloto de Redis.
- [ ] Ejecutar las entregas de la estrategia: medir la línea base, asegurar la sincronización de stores, optimizar el cuello de botella y decidir el piloto de Redis con mediciones.

- [x] Implementar la verificación de correo en el registro. El alta se completa al canjear el enlace y elegir nombre y contraseña. Las cuentas existentes conservan su acceso y su estado activo o inactivo.
- [x] Integrar Resend como proveedor configurable para pruebas de envío real.
- [ ] Probar la entrega real con una cuenta de Resend. Antes de habilitar nuevas altas en producción, verificar un dominio propio para el remitente, configurar el origen HTTPS del frontend, aplicar la migración `67a9df5306ba` y comprobar la entrega de extremo a extremo.
- [x] Aislar en `execute_pending` los fallos de flush por recurrencia. La prueba en `ci/test_recurring_transactions.py` provoca un fallo de PostgreSQL al actualizar la recurrencia intermedia y comprueba que las dos válidas persisten y avanzan. La fallida conserva su fecha y no deja movimiento. El reintento conserva los IDs de los dos movimientos y devuelve cero ejecuciones nuevas.
- [x] Implementar la tarea de recurrencias automáticas sin login y cierre de metas vencidas. El comando y `POST /recurring-transactions/execute-pending` usan el mismo servicio. PostgreSQL bloquea las recurrencias mientras se confirma el movimiento, sus asignaciones, el avance de fecha y la notificación. Cada invocación procesa hasta una fecha por recurrencia; si quedan fechas atrasadas, las siguientes invocaciones las procesan en orden. Las recurrencias manuales conservan su flujo de confirmación y su aviso al iniciar sesión.
- [ ] Configurar el cron en el entorno desplegado y verificar que se ejecuta con la zona horaria esperada. Siguen pendientes los demás puntos del paso 4.

### Verificación de correo

- `POST /users/register` recibe `{mail}` y acepta la solicitud con `202`. `POST /users/resend-verification` recibe el mismo cuerpo y responde igual para direcciones existentes, desconocidas y pendientes. El registro y el reenvío usan Turnstile cuando está configurado y cuotas públicas por IP. Confirmación y reenvío comparten el límite independiente `RATE_LIMIT_EMAIL_VERIFICATION` (por defecto `10/600`).
- El enlace lleva el token en el fragmento y vence a los 30 minutos. La base guarda su hash. `POST /users/verify-email` recibe `{token, name, password}` y, al responder `201`, crea la cuenta activa y su cartera General y consume el token en la misma transacción. El login conserva su contrato y solo funciona una vez creada la cuenta.
- Los reenvíos exitosos sustituyen el enlace anterior y se espacian al menos un minuto. Si falla la primera entrega, se conserva la solicitud. Si falla un reenvío, el enlace anterior sigue siendo válido hasta su caducidad. El fallo se registra sin dirección ni token. Una solicitud aceptada indica que se puede intentar la entrega, que se realiza después de responder.
- Para pruebas locales, usa `EMAIL_PROVIDER=outbox` (valor predeterminado) y configura `EMAIL_TEST_OUTBOX` con la ruta de un directorio privado accesible al backend. Tras solicitar el registro, abre el enlace del archivo `.eml` generado. El buzón local se desactiva con `ENVIRONMENT=production`.
- Configura `EMAIL_VERIFICATION_FRONTEND_ORIGIN` con el origen de la SPA (por defecto `http://localhost:3000`) y aplica `alembic upgrade head` antes de usar el flujo con el esquema existente. Con el proveedor sin configurar, el registro y el reenvío responden `503` para todas las direcciones. El login y la confirmación de enlaces ya emitidos siguen disponibles.

**Validación de la verificación.** En PostgreSQL 15.20 desechable pasaron 30 pruebas enfocadas (`python -m pytest ci/test_email_verification.py ci/test_password.py ci/test_captcha.py -o addopts= -q`) y las 111 de la suite (`python -m pytest ci -o addopts= -q`). La suite emitió los dos avisos preexistentes de serialización de Pydantic en metas. En otra base desechable pasaron la actualización, la bajada a la revisión anterior, la vuelta a `head` y `alembic check`. Una cuenta creada antes de la migración pudo iniciar sesión después de aplicarla. Pasaron el build de frontend y `git diff --check`. Vite avisó por el tamaño del bundle. Lint pasó de 29 a 28 errores preexistentes, sin errores nuevos.

En Chromium, con PostgreSQL desechable y el buzón `.eml`, pasaron la solicitud de alta, el rechazo del login previo, el reenvío, el rechazo del enlace sustituido, la confirmación con el enlace nuevo, el rechazo de su reutilización y el login hasta Resumen. Turnstile se desactivó en el recorrido y el minuto de espera para reenviar se simuló en la base de prueba. Las pruebas de integración cubren Turnstile y el límite entre envíos.

#### Prueba real con Resend

1. En el panel de Resend, crea una clave con permiso **Sending access** y cárgala como `RESEND_API_KEY` solo en el entorno privado del backend. En zsh puedes introducirla sin eco con `read -rs RESEND_API_KEY` y luego ejecutar `export RESEND_API_KEY` en la terminal desde la que arrancas el backend. [Claves de Resend](https://resend.com/docs/api-reference/api-keys/create-api-key)
2. Configura `EMAIL_PROVIDER=resend`, `EMAIL_FROM=onboarding@resend.dev` y `EMAIL_VERIFICATION_FRONTEND_ORIGIN=http://localhost:3000` para la SPA local. Reinicia el backend con esas variables y usa una base de desarrollo migrada en la que aún no exista la cuenta de prueba. El proveedor seleccionado es el único que se usa. [API de envío](https://resend.com/docs/api-reference/emails/send-email)
3. Abre `/register` en la SPA y solicita el alta con el correo asociado a tu cuenta de Resend. Comprueba la recepción en tu buzón. Para probar el reenvío, espera al menos un minuto desde la primera solicitud y usa `/resend-verification` antes de confirmar. Comprueba que el enlace anterior se rechaza, confirma con el más reciente y prueba el login. Un `202` de Finsy solo confirma la aceptación de la solicitud. El panel de Resend permite consultar el estado del envío. [Límite de destinatarios de resend.dev](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain)
4. Para enviar a otros destinatarios, queda pendiente verificar un dominio propio en Resend con los registros DNS que indique el panel, incluido SPF y DKIM, y cambiar `EMAIL_FROM` a una dirección de ese dominio. [Dominios verificados](https://resend.com/docs/dashboard/domains/introduction)

**Validación de Resend.** Pasaron las 125 pruebas de backend (`python -m pytest ci -o addopts= -q`) en PostgreSQL 15.20 desechable, con los dos avisos preexistentes de serialización de Pydantic en metas. Las respuestas simuladas cubren aceptación, 401, 403, 429, 500, 503, timeout y respuestas 200 sin JSON válido o sin identificador. Se comprobó que un primer fallo permite reintentar, que un fallo de reenvío conserva el enlace anterior y que el fallo se registra sin exponer correo, token ni clave. También pasaron `pip check` y `git diff --check`. La entrega real queda pendiente de una credencial configurada en el backend.

### Invocar la tarea programada

Programa un cron externo, por ejemplo cada hora, con el entorno del backend, acceso a PostgreSQL y las migraciones aplicadas. Ejecuta el comando desde `backend/` con el Python del entorno de la aplicación. El proceso usa la fecha local del backend.

```sh
python -m app.scripts.run_scheduled_finances
```

Con Docker Compose, desde la raíz del repositorio:

```sh
docker compose -f docker/docker-compose.yml exec -T backend python -m app.scripts.run_scheduled_finances
```

En cada pasada, la tarea registra las recurrencias automáticas vencidas de cuentas activas y cierra las metas cuyo `end_date` es anterior a hoy, incluso para cuentas activas sin recurrencias. El cambio de estado y el aviso de cada meta se confirman juntos. El comando registra el total de movimientos y devuelve código 1 si hubo fallos; las ejecuciones confirmadas quedan persistidas y el cron puede reintentar.

**Validación del paso 4 (recurrencias y metas).** En una base desechable de PostgreSQL 15.20 pasaron las 102 pruebas de `python -m pytest ci -q`. La suite conservó los dos avisos de serialización de Pydantic de las pruebas de metas. Las tres pruebas de `python -m pytest ci/test_recurring_transactions.py -q` cubrieron el fallo aislado por recurrencia, la ejecución del comando sin login, la exclusión de confirmaciones manuales, el reintento, el solapamiento con el endpoint y el cierre de metas sin recurrencias. Pasó `git diff --check`.

## Seguridad (ver `docs/SECURITY.md`)

Validación del 6 de diciembre de 2026: pasaron 15 pruebas enfocadas de migración, cuotas y cabeceras en PostgreSQL 15 desechable (`ci/test_security_notification_migration.py`, `ci/test_rate_limit_writes.py` y `ci/test_security_headers.py`). La prueba de migración usa un esquema aislado y lo elimina al terminar. Los demás pendientes de seguridad siguen abajo.

- [ ] Adaptar la CSP al dominio real de la API en AWS y a la configuración final del frontend. `frontend/vercel.json` contiene un host de ejemplo y usa `Content-Security-Policy-Report-Only`, que no bloquea violaciones; probarla y después activarla en el servicio que entregue el frontend.
- [ ] Configurar y verificar las variables de CAPTCHA, cuotas y demás ajustes de seguridad en el despliegue elegido; adaptar las instrucciones de Render/Vercel de `docs/SECURITY.md` a AWS.
- [x] Probar el downgrade de `c3e8a5b71d94` con filas para cada valor del ENUM: se conservaron las cinco filas anteriores y se eliminaron solo las tres nuevas; el upgrade posterior restauró los valores y permitió insertarlos otra vez.
- [ ] Decidir `ALLOWED_HOSTS` para `TrustedHostMiddleware` según los dominios y health checks reales de AWS.
- [ ] Revisar la configuración de proxies e IP del cliente para la arquitectura elegida: no confiar en cabeceras que pueda falsificar el cliente para controles de seguridad.
- [x] Exponer `Retry-After` mediante CORS; una prueba de cuota verifica el 429 para un origen permitido y que un origen no autorizado no recibe permiso CORS.
- [ ] Programar la purga de logs (`python -m app.scripts.purge_logs --apply`) y definir su retención.
- [ ] Evaluar sustituir los tokens en `localStorage` por cookies `httpOnly` con `SameSite` y protección CSRF; requiere modificar el flujo de autenticación.
- [x] Usar la misma respuesta de aceptación para las direcciones elegibles, existentes y desconocidas en las solicitudes válidas de registro y reenvío.
- [ ] Evaluar un almacenamiento compartido para límites y cuotas si se usan varios procesos o instancias: actualmente viven en memoria y se reinician con el proceso.

## Frontend

- [x] Sustituir las listas y campos de fecha nativos por `ui/Select` y `ui/DateField` (27 de diciembre; en pantallas táctiles siguen los nativos). Revisado en Chromium con API simulada a 320, 390 y 1280 px, claro y oscuro.
- [ ] Selectores: probar en un teléfono real (usa los controles nativos) y, en escritorio, Firefox, Safari y lector de pantalla.
- [x] Dar una pasada general de diseño y consistencia visual (rediseño del 25 de diciembre).
- [x] Revisar la aplicación del branding en landing, barra lateral y favicon (logo SVG en `Logo.tsx` y `favicon.svg`).
- [x] Montos con coma: «1,500» se guarda como 1500 en movimientos y recurrentes. La coma solo separa miles; una coma ambigua («12,50») muestra un error y no se guarda. Los montos ya guardados no se modifican. Pruebas en `frontend/tests/numberInput.test.ts`.
- [ ] En móvil, la gráfica por día abre en hoy y el eje de montos queda fuera de la vista al desplazarse; evaluar un eje fijo.
- [ ] Unificar centavos: algunas listas muestran «$599.00» y otras «$599».
- [ ] La descripción de la cartera General dice «Wallet» y la exportación usa «Ingreso»/«Egreso»; ambos textos vienen del backend.
- [x] Corregir el desbordamiento de los botones «Nuevo ingreso»/«Nuevo egreso» en pantallas estrechas (~375 px) en `TransactionsView.tsx`. En Chromium se verificaron ambos controles, el menú de exportación y la apertura y cierre de los formularios a 375 y 1440 px con respuestas de API simuladas. Pasaron build y lint en una copia temporal; el build mantiene el aviso de bundle mayor a 500 kB.

## Pruebas y CI

- [x] Configurar Vitest y React Testing Library y ejecutar `npm test` en CI. Siete pruebas cubren login, errores de credenciales y CAPTCHA, creación y edición de egresos, validación del monto, fallo de guardado y actualización del historial y stores; las respuestas HTTP y el almacenamiento se aíslan en memoria. En una copia temporal con `npm ci` pasaron `npm test`, `npm run build` y `npm run lint` (Node 26); el build conserva el aviso de bundle mayor a 500 kB. La ejecución del workflow en GitHub y las pruebas en un navegador real siguen pendientes. Ampliar la cobertura a ingresos y otros flujos cuando corresponda.
- [x] Ejecutar la suite de backend contra PostgreSQL 15. Pasaron 99 pruebas en una base dedicada. Para repetirla, usar `DATABASE_URL="...finanzas_test" pytest ci -v`; la suite trunca tablas y elimina el esquema, así que debe apuntar a una base desechable.
- [x] Corregir los 27 errores de lint del frontend y ejecutar lint como paso obligatorio antes del build en GitHub Actions. Pasaron `npm run lint`, `npm run build` y `git diff --check` en una copia temporal del frontend con `npm ci`; Vite conserva el aviso de bundle mayor a 500 kB. La ejecución real del workflow en GitHub y la verificación de los flujos en navegador quedan pendientes. La carga inicial de notificaciones conserva una excepción puntual de lint: usa una ref para evitar solicitudes simultáneas y actualiza el estado tras la respuesta.
- [x] Completar la revisión de vulnerabilidades Python. PyJWT 2.15.1 sustituye a python-jose (sin versión corregida) y con él salen ecdsa, rsa, pyasn1 y six; FastAPI pasa a 0.168.4 y Starlette a 1.11.2. También se retiraron passlib y `sql`, que no usa el código activo. En Python 3.11, con instalación limpia y PostgreSQL 15 desechable, pasaron 150 pruebas, `pip check` y el ciclo de Alembic; `pip-audit` sobre el entorno instalado no informó avisos en las dependencias de producción. Los access tokens HS256 ya emitidos siguen siendo válidos.
- [x] Hacer obligatorias en CI las auditorías de dependencias (`pip-audit` y `npm audit --omit=dev`).
- [x] Eliminar `backend/app/db/session.py` y `backend/app/routes_bak/`, que nadie importaba.
- [x] Revisar npm: `npm audit` detectó 23 paquetes afectados; `npm audit fix` actualizó el lockfile dentro de los rangos existentes y después informó cero vulnerabilidades. `npm audit --omit=dev` también informó cero. En una copia temporal con Node 26 pasaron siete pruebas, lint y build; el build mantiene el aviso de bundle mayor a 500 kB. Verificar el workflow real con Node 20 en GitHub.

## Despliegue temporal en AWS

Solo para probar y aprender; el destino final es Vercel, Render y Neon.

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

- [x] Añadir un `.env.example` en la raíz sin secretos y corregir las instrucciones de instalación del README: Compose recibe explícitamente el archivo para interpolación, se documenta el buzón temporal de verificación y se corrige el comando de categorías. `docker compose --env-file .env.example -f docker/docker-compose.yml config --quiet` pasó; falta probar la instalación completa desde cero.
- [ ] Completar el README con pruebas, capturas, arquitectura, despliegue y una licencia cuando se haya decidido.

## Funciones futuras

- [ ] Definir el alcance antes de añadir IA: por ejemplo, análisis de gastos, detección de anomalías o captura de movimientos en lenguaje natural.
- [ ] Considerar internacionalización más allá del idioma actual.
- [ ] Decidir cómo recalcular `next_execution` antes de permitir editar tipo, frecuencia o fecha inicial de una recurrencia.
- [ ] Evaluar permitir cambiar el tipo de una regla de cartera; actualmente se elimina y recrea.
- [ ] Decidir si agregar y agrupar notificaciones `RULE_MATCHED` para evitar ruido.

Blockchain se descartó para este proyecto; si se explora, hacerlo por separado y con una necesidad concreta.
