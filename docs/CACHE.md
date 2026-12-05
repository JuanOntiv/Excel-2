# Estrategia de caché para Finanzas

**Estado: plan propuesto, pendiente de implementación y medición.** PostgreSQL seguirá siendo la fuente de verdad. Zustand conservará las entidades en memoria por sesión. Redis queda previsto como caché opcional de lecturas del backend, con un criterio explícito para activarlo. El plan conserva el contrato de la API y requiere acuerdo expreso para introducir persistencia de entidades en el navegador o caché HTTP.

## 1. Medir el recorrido que se quiere acelerar

Comparar con datos sintéticos una cuenta con menos de 500 movimientos y otra con varios miles. Medir el login, el primer acceso al dashboard, el cambio entre ingresos y gastos y la ejecución de una recurrencia. Registrar peticiones, bytes, tiempo al primer lote y tiempo hasta totales completos. En la API, registrar por ruta volumen, latencia p95, número de consultas y tiempo SQL. Usar métricas agregadas sin importes, correos ni identificadores de usuario.

El dashboard calcula los indicadores desde el store cuando la carga termina. Acelerar [el resumen de la API](../backend/app/routes/transactions.py) solo beneficiaría a sus consumidores efectivos. Si domina la transferencia de todo el historial, evaluar un resumen calculado en SQL para la primera pantalla y paginación para el detalle. Verificar que los totales y filtros coincidan antes de cambiar [el dashboard](../frontend/src/pages/Dashboard.tsx). Para metas, medir las consultas de progreso por meta dentro de una sola petición y evaluar su cálculo en conjunto.

## 2. Asegurar la caché de la sesión

Empezar en [el store de transacciones](../frontend/src/store/transactionsStore.ts) y aplicar el mismo contrato a categorías, carteras, metas y recurrencias.

- Compartir una carga activa por recurso. Si se confirma una escritura durante la lectura, marcar el recurso pendiente de refresco y agrupar invalidaciones hasta que termine la carga. Descartar resultados superados por una escritura y publicar el refresco completo de forma atómica cuando ya exista una copia completa.
- Asociar lecturas y escrituras asíncronas con la sesión que las inició. Al hacer logout, avanzar la generación y vaciar los stores. Comprobar la generación antes de publicar datos, errores o efectos sobre otros stores y antes de limpiar la referencia a una petición en curso.
- Mantener la carga inicial de transacciones en lotes de 500 y mostrar totales solo en estado ready. Conservar orden por fecha e ID descendentes. Si falla un refresco, distinguir el último resultado completo del intento fallido y permitir reintentar.
- Propuesta de frescura: aplicar las escrituras propias al confirmarse. Para otras pestañas, emitir una señal por usuario y recurso después del éxito, sin transmitir entidades. Para cambios desde otro dispositivo o desde tareas programadas, revalidar al recuperar el foco cuando haya vencido el intervalo acordado. Elegir el intervalo tras medir el coste de recargar historiales grandes.

| Escritura confirmada | Qué debe quedar actualizado |
|---|---|
| Crear, editar o borrar movimiento | Movimiento y asociaciones devueltas por la API, totales derivados y progreso de metas calculado en servidor. |
| Cambiar regla de cartera | Releer asociaciones de transacciones y filtrar por wallet_ids. Revisar metas si el servicio afecta su progreso. |
| Ejecutar recurrencia manual o automática | Recurrencia, movimientos y metas. En el login, esperar la carga activa y refrescar si hubo ejecuciones. Al omitir una ocurrencia, actualizar la recurrencia. |
| Cambiar preferencia de categoría | Actualizar color o visibilidad del usuario conservando las categorías ocultas en memoria. |
| Editar o eliminar cartera, categoría o meta | Aplicar la respuesta al store propietario y comprobar en el servicio si la operación modifica asociaciones o recursos dependientes. |

## 3. Decidir y desplegar Redis

**Activación propuesta:** seleccionar una lectura con tráfico repetido por usuario, coste relevante después de optimizar SQL y un objetivo de latencia acordado. Probar con la misma carga y distribución de usuarios antes y después. Activar solo si mejora el p95 del recorrido afectado y el ahorro de trabajo en PostgreSQL justifica el coste operativo. Registrar la decisión y las mediciones, incluso si se pospone Redis.

1. Pilotar un solo agregado de solo lectura. Para el resumen por fechas, autenticar primero y formar la clave con entorno, versión del formato, UUID del usuario autenticado, revisión del agregado y fechas normalizadas, incluidos límites abiertos. Guardar únicamente los campos de respuesta necesarios. Acotar los rangos admitidos en caché según uso observado.
2. Para ofrecer lectura actualizada tras un commit, mantener en PostgreSQL una revisión por usuario y agregado. Incrementarla en la misma transacción que cada cambio que afecte el resultado, incluidas tareas programadas. En el resumen cuentan los movimientos y los metadatos devueltos de General. Al leer, obtener primero la revisión y consultar Redis con esa clave. Ante un fallo de caché, calcular en PostgreSQL y publicar bajo la revisión leída. Una lectura antigua que termine tarde solo puede rellenar la clave antigua. Medir también el coste de consultar la revisión.
3. Probar inicialmente un TTL de 60 segundos para el piloto y ajustarlo a la reutilización medida. El TTL elimina versiones antiguas. Configurar límite de memoria y expulsión de claves. Ante caída, timeout o valor ilegible, ir directamente a PostgreSQL con tiempos de espera acotados. Las escrituras financieras deben poder completarse aunque Redis esté caído.
4. Añadir Redis opcional en Compose para desarrollo. Antes de producción confirmar proveedor, región, número de réplicas de la API y coste. Usar conexión privada, credenciales en el gestor de secretos y TLS para conexiones remotas. Desplegar con activación por configuración y capacidad de volver a lecturas directas. Tratar cuotas y bloqueos de login como una decisión independiente con sus propios requisitos de disponibilidad y memoria.
5. Observar aciertos, fallos, latencia, expulsiones, memoria y carga sobre PostgreSQL durante una caída. Revertir la activación ante discrepancias de datos, regresión de latencia o saturación del backend. Comprobar capacidad con Redis desactivado antes de ampliar el piloto.

## 4. Pruebas y orden de entrega

| Entrega | Criterio de aceptación |
|---|---|
| Línea base | Repetir los mismos recorridos con datos pequeños y grandes. Identificar si domina red, SQL o cálculo en navegador. |
| Stores y sincronización | Simular respuestas tardías, cambio de cuenta, fallo de un lote y escritura durante refresco. Verificar aislamiento, ausencia de filas duplicadas u omitidas, totales completos y navegación sin peticiones redundantes. Probar dos pestañas y un cambio originado en servidor. |
| Optimización del cuello de botella | Comparar contra la línea base y comprobar los mismos resultados con filtros y con fechas iguales en los límites de página. |
| Piloto de Redis, si cumple el criterio | En PostgreSQL y Redis dedicados a pruebas, comparar lecturas con y sin caché para dos usuarios y varios rangos. Cubrir commit, rollback, lectura antigua que finaliza tras una escritura, caducidad, ejecución programada y caída y recuperación de Redis. Verificar el procedimiento de desactivación. |

Usar las pruebas de frontend, lint y build para los stores. Para cambios de endpoints, persistencia o migraciones, añadir pruebas en ci/ y ejecutar la suite con una base PostgreSQL dedicada a finanzas_test. Anotar mediciones y resultados reales en el seguimiento de cada entrega.
