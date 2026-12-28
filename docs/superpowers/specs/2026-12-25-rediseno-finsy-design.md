# Rediseño completo de Finsy

**Fecha:** 25 de diciembre de 2026
**Estado:** aprobado el 25 de diciembre de 2026, incluidas las decisiones de la sección 6
**Maqueta aprobada:** <https://claude.ai/artifact/CPncnaH27Pf2EisAizrLLe>, página «Negro y lima + vino y dorado» (privada, solo la abre su dueño)

La maqueta cubre la portada, el inicio y el móvil, en claro y oscuro. Las demás secciones se describen aquí por primera vez y **todavía no tienen maqueta**.

## 1. Qué se busca

Rehacer desde cero la apariencia de la app: colores, marca, acomodo, tarjetas y textos. Hoy se ve como un panel genérico. La nueva versión debe responder primero a «¿cuánto puedo gastar?» y dejar el análisis detallado a un toque.

**Objetivos**

- Una identidad propia, igual en la portada, la app y el móvil.
- El inicio se entiende en unos segundos, sin elegir periodos ni filtros.
- Un movimiento se anota desde cualquier pantalla.
- Se conserva todo lo que la app ya hace.

**Fuera de alcance**

- Cambios en el backend, la API o la base de datos.
- Funciones nuevas, como presupuestos, cuentas bancarias u otras monedas.
- Persistir datos en el navegador o cambiar cómo se cargan.

**Lo que haría fallar el rediseño**

- Rosa, flores o tarjetas en tonos pastel.
- Demasiadas tarjetas de color: casi todas son neutras.
- Mostrar un total incompleto como si fuera correcto.
- Prometer en la portada algo que la app no hace.

## 2. Identidad

### Color

Cada color tiene un papel fijo:

| Color | Papel |
|---|---|
| Negro | Base, cifra principal, menú activo y botón principal en claro |
| Lima | Lo que tienes y lo que avanzas; botón principal en oscuro |
| Vino | Lo que sale o está por salir |
| Dorado | Lo que pide atención: hoy, próximos pagos, el aviso del menú |

| Uso | Claro | Oscuro |
|---|---|---|
| Fondo | `#f1f2f2` | `#0f1012` |
| Tarjeta | `#ffffff` | `#1b1d20` |
| Texto | `#17191c` | `#f3f4f4` |
| Texto secundario | `#585d68` | `#a9adb3` |
| Línea | `#e6e6e3` | `#303338` |
| Pista de barras | `#e9e9e6` | `#383b41` |
| Ficha neutra (icono, etiqueta) | `#ededea` | `#303338` |
| Tarjeta principal | `#17191c` | `#2a2e34` |
| Lima | `#c4ee3d` | `#c4ee3d` |
| Vino | `#6a1828` | `#741c2d` |
| Dorado | `#e9b03c` | `#e9b03c` |
| Barra sin resaltar | `#b9bdc4` | `#5b6068` |
| Ingreso | `#17693f` | `#7fd3a4` |
| Error y borrar | `#b3261e` | `#ff9d8f` |
| Borde de campos | `#868b94` | `#7a808a` |

Reglas de uso:

- **Sobre lima y dorado el texto siempre es negro.** El contraste es de 13:1 y 9:1.
- **Lima y dorado nunca son color de texto sobre blanco.** Tampoco van solos como señal: la barra dorada de hoy lleva la etiqueta «Hoy».
- **El vino no se usa en gráficas sobre fondo oscuro**, porque casi no se distingue (1.6:1). Ahí se usan lima y gris.
- **El vino no significa error.** Los errores tienen su propio rojo, un icono y un texto.
- Un gasto normal va en el color del texto, con «−». Un ingreso va en verde, con «+».

### Letra, forma y logo

- **Letra:** Plus Jakarta Sans en toda la app, de 400 a 800. Sustituye a las cuatro familias actuales.
- **Formas:** tarjetas con radio de 28 px (26 en móvil), botones de 16, fichas de 12. Sin borde ni sombra; las separa el fondo. Los paneles flotantes sí llevan sombra.
- **Espacios:** 16 px entre tarjetas (12 en móvil) y 24 px dentro (20 en móvil).
- **Logo:** tres pilas de monedas que crecen (vino, dorado y lima), en un cuadro negro (`#2a2e34` en oscuro). Se dibuja como SVG, y el icono de la pestaña usa el mismo dibujo.
- **Nombre:** en el logotipo se escribe «finsy». En textos y en la pestaña, «Finsy». Hoy es «FINSY».

### Voz

Frases cortas, de tú, sin jerga y sin regaños.

| Hoy | Nuevo |
|---|---|
| Resumen | Tu dinero, a tu ritmo (en el menú, «Inicio») |
| Ingresos / Egresos | Entró / Salió |
| Transacciones | Movimientos |
| Egresos por categoría | ¿A dónde se fue? |
| Transacciones recientes | Lo último |
| Próximas ejecuciones | Lo que viene |
| Transacciones recurrentes | Recurrentes |
| Ejecutar ahora | Registrar ahora |

Los mensajes de error dicen qué pasó y qué hacer. Los que envía el servidor se siguen mostrando tal cual.

## 3. Estructura y navegación

**Escritorio.** Menú lateral con Inicio, Movimientos, Carteras, Metas, Recurrentes y Categorías. Administración solo aparece para administradores. Al pie van la tarjeta dorada de ánimo y la cuenta, con Historial, Configuración, tema y Cerrar sesión. Las notificaciones y «Nuevo movimiento» van a la derecha del título.

**Tableta (768 a 1099 px).** El menú se reduce a iconos con nombre accesible. Sustituye al botón manual para contraerlo.

**Móvil.** Barra inferior con Inicio, Movimientos, **+**, Carteras y Metas. Arriba van el logo, las notificaciones y un botón de cuenta. Recurrentes y Categorías son pestañas dentro de Movimientos, y la cuenta abre una hoja con Historial, Configuración, Administración, tema y Cerrar sesión. El botón de cuenta no está en la maqueta: sin él, el móvil perdería el acceso a esas secciones.

| Ruta | Cambio |
|---|---|
| `/movements` | Nueva. Une Ingresos y Egresos; acepta `?type=income` y `?type=expense` |
| `/income`, `/expenses` | Redirigen a `/movements` con su filtro |
| Las demás | No cambian |

Las notificaciones de movimientos apuntan hoy a `/income` y `/expenses`, y pasan a la ruta nueva.

## 4. Secciones

### 4.1 Portada

Titular «Tu dinero, a tu ritmo», botón «Crear cuenta gratis» y una gráfica de gasto diario con datos de ejemplo. Siguen cuatro tarjetas: cuánto puedes gastar, pagos fijos, categorías y metas. Cierra una franja en vino con el botón en dorado.

La gráfica y las tarjetas llevan la nota «Datos de ejemplo». La frase de la maqueta «Lo que ves es tuyo de verdad» cambia a «Lo que ves ya descuenta tus pagos fijos».

### 4.2 Inicio

El inicio siempre muestra **el mes en curso, del día 1 a hoy**. El selector de periodo pasa a Movimientos. La opción «Mes» actual es una ventana móvil que termina hoy, así que el inicio necesita su propio cálculo de fechas.

| Tarjeta | Contenido |
|---|---|
| **Puedes gastar** (negra) | Cifra grande, monto por día, saldo y total por pagar |
| **Entró** y **Salió** | Total del mes y barras. Entró: los ingresos más altos. Salió: por semana |
| **El ritmo de tu mes** | Gasto por día; destaca los dos más altos en vino y hoy en dorado |
| **¿A dónde se fue?** | Las cinco categorías con más gasto |
| **Lo último** | Los cuatro movimientos más recientes, sin importar el mes |
| **Meta** (lima) | La meta activa que termina antes |
| **Lo que viene** (vino) | Los dos próximos pagos, con montos en dorado |
| **Aviso del menú** (dorado) | «Vas bien. Guardaste $X en diciembre» |

En oscuro, los dos días más altos van en lima. En móvil el orden es: Puedes gastar, Entró y Salió, Lo que viene, Lo último, ritmo, meta y categorías.

#### Cómo se calcula «Puedes gastar»

```
saldo        = todo lo que entró − todo lo que salió, hasta hoy
por pagar    = gastos recurrentes activos que faltan hasta fin de mes
             + gastos ya anotados con fecha futura dentro del mes
puedes gastar = saldo − por pagar
por día      = puedes gastar ÷ días que quedan, contando hoy
```

Ejemplo de la maqueta: 12,900 − 4,480 = 8,420, y entre 8 días son unos 1,052 al día.

- Los ingresos futuros **no se suman**: es mejor quedarse corto que prometer dinero que no ha llegado.
- Una recurrencia diaria o semanal cuenta todas las veces que faltan en el mes, no solo la próxima.
- Los pagos vencidos sin confirmar cuentan como por pagar.
- Las recurrencias pausadas o canceladas no cuentan.
- Se calcula en el navegador con datos ya cargados. Las fechas avanzan con las mismas reglas que el servidor; por ejemplo, del 31 de enero pasa al 28 o 29 de febrero.
- Las metas no se descuentan.

**Casos especiales**

- **Saldo insuficiente:** la tarjeta dice «Te faltan $X para cubrir tus pagos», sin monto por día.
- **Mes en negativo:** el aviso dice «Ojo con el ritmo. Salieron $X más de los que entraron».
- **Datos incompletos:** ningún total se muestra hasta cargar *todos* los movimientos y recurrencias.
- **Cuenta nueva:** «Anota tu primer movimiento» sustituye a las gráficas, y se ofrecen los pagos fijos y la primera meta.
- **Sin metas o sin pagos próximos:** la tarjeta conserva su lugar e invita a crear uno.

### 4.3 Movimientos

Une Ingresos y Egresos, que hoy ya comparten la misma vista.

- **Arriba:** Todo, Entró o Salió; periodo (los seis actuales) y cartera. La cartera elegida se sigue recordando.
- **Resumen:** en Todo, lo que entró, lo que salió y la diferencia. En Entró o Salió, total, movimiento mayor y promedio mensual. Conserva la comparación con el periodo anterior.
- **Gráficas:** barras por tiempo y barras por categoría. Las barras sustituyen a la dona.
- **Lista:** agrupada por día, con búsqueda, categoría, montos y fechas. En móvil los filtros se abren en una hoja. Al tocar una fila se ve el detalle, con editar y eliminar.
- **Alcance:** la lista sigue mostrando todo el historial, sin importar el periodo de las gráficas. Lleva el título «Todo tu historial» para que se entienda.
- **Descargar:** CSV o Excel, con el periodo, tipo, cartera y categoría elegidos, como hoy.

### 4.4 Nuevo movimiento

El mismo formulario se abre desde el botón del título y desde el **+** del móvil. Primero se elige **Salió** o **Entró** (Salió por defecto) y después monto, concepto, categoría, fecha, cartera y descripción opcional. Solo aparecen las categorías que corresponden al tipo. Al editar, el tipo no se cambia, igual que hoy.

En móvil es una hoja inferior y en escritorio una ventana. Si falla el guardado, se queda abierto con los datos escritos.

### 4.5 Carteras

- **Lista:** la cartera General va primero, en negro y más grande. Las demás son tarjetas blancas con nombre, saldo, cuánto entró y salió en el mes y número de movimientos. Los saldos son nuevos en esta pantalla; se calculan con datos ya cargados.
- Una nota aclara: «Un movimiento puede estar en varias carteras, así que sus saldos no se suman».
- **Detalle:** saldo del periodo, entró, salió, número de movimientos, mayores y promedios. Conserva gráficas, historial, descarga y edición.
- **Reglas:** pasan de la lista al detalle y se leen como frases: «Si el concepto dice *Netflix*, va aquí». Se conservan los cinco tipos. General no tiene reglas ni se puede eliminar.

### 4.6 Metas

- Tarjetas con nombre, avance, monto, lo que falta y fecha límite. La que termina antes va en lima; las demás, en blanco.
- Los límites de gasto usan la barra en vino y dicen «Te quedan $X» o «Te pasaste por $X».
- Una meta de ahorro o ingreso sin alcanzar se muestra **en progreso**, no como algo malo. Hoy sale en rojo, porque el servidor solo la da por encaminada al llegar al objetivo.
- El avance lo sigue calculando el servidor.
- Al llegar al objetivo o pasar el límite aparece un aviso para cerrarla o dejarla abierta. Nada se cierra al tocar por error.
- Las cerradas y canceladas pasan a «Metas anteriores», plegada.

### 4.7 Recurrentes

- **Por confirmar:** arriba, en dorado, con **Confirmar** y **Omitir** para cada fecha.
- **Lo que falta este mes:** total por pagar y lista por fecha. Es el mismo cálculo que usa el inicio.
- **Todas:** nombre, frecuencia, próxima fecha, monto y si se registra sola o pide confirmación. Se agrupan en activas, pausadas y canceladas.
- Acciones actuales: registrar ahora, editar, pausar, reanudar y cancelar.
- Al editar, tipo, frecuencia y fecha de inicio siguen bloqueados.

### 4.8 Categorías

- Dos grupos: «Tuyas» y «De Finsy», con color, icono, nombre y tipo.
- Se conservan crear, editar, eliminar, ocultar, mostrar ocultas y cambiar el color. Las de Finsy no se editan ni se eliminan.
- **Color:** el color elegido se ve como un punto junto al nombre, aquí, en los movimientos y en las gráficas. Las barras van en un solo tono, como en la maqueta.
- **Iconos:** las categorías no guardan icono. Las 14 de Finsy reciben uno según su nombre; las demás muestran su inicial.
- Los colores sugeridos dejan de incluir rosa. Un color que ya hayas guardado no cambia.

### 4.9 Entrar y crear cuenta

Incluye entrar, crear cuenta, reenviar enlace, completar registro y recuperar cuenta. En escritorio, el formulario va a la izquierda y una tarjeta negra con las monedas de la marca a la derecha. En móvil solo queda el formulario.

Cambia la apariencia, no el funcionamiento: se conservan la verificación de seguridad, los avisos de sesión, los límites de intentos y los requisitos de contraseña.

### 4.10 Historial, Configuración y Administración

- **Historial:** actividad agrupada por día, con los filtros actuales.
- **Configuración:** Perfil, Contraseña, Apariencia y «Cuenta y sesiones», que sustituye a «Zona de peligro». Las acciones delicadas siguen pidiendo confirmación o contraseña, como hoy.
- **Administración:** la tabla actual con el estilo nuevo. En móvil, cada usuario es una tarjeta.
- **Página no encontrada:** «Aquí no hay nada» y un botón a Inicio.

### 4.11 Elementos compartidos

- **Notificaciones:** panel en escritorio y hoja en móvil. Las no leídas llevan un punto dorado.
- **Confirmaciones:** el botón dice la acción, por ejemplo «Eliminar», no «Confirmar».
- **Carga:** siluetas grises con la forma del contenido, nunca ceros provisionales.
- **Error de carga:** mensaje y botón «Reintentar» dentro de la tarjeta afectada.
- **Accesibilidad:** contraste AA en textos, foco visible, controles de 44 px, etiquetas en todos los campos y botones de icono, y gráficas con descripción. Se respeta la preferencia de menos movimiento.
- **Montos:** las cifras grandes del inicio y la portada omiten los centavos solo si son cero. Las listas siempre los muestran.

## 5. Cómo se construye

### Opciones

| Opción | A favor | En contra |
|---|---|---|
| A. Cambiar solo los colores y luego mover piezas | Resultado visible muy pronto | El color de acento actual se usa como fondo con texto blanco y como texto. Con lima, ambos usos serían ilegibles |
| **B. Piezas nuevas y migración por secciones** | Cada etapa se prueba; no toca los datos | Durante el trabajo conviven dos estilos en la rama |
| C. Una app nueva en paralelo | Libertad total | Duplica pantallas y arriesga lógica ya probada |

**Elegida: B.** Se trabaja en una rama y se fusiona cuando esté completa, porque fusionar en `main` todavía actualiza el despliegue actual.

### Lo que no se toca

- `frontend/src/store/` sigue siendo la única fuente de datos de movimientos, carteras, categorías, metas y recurrentes. Los componentes no llaman a la API para esos datos.
- El progreso de metas viene del servidor.
- Las carteras se filtran por `wallet_ids`, no por `wallet_id`. General incluye todo.
- `brand.ts` sigue sin imports, y el título de la pestaña se sigue insertando al compilar.
- Moneda y fechas usan solo `utils/date.tsx`.

### Etapas

1. **Base:** colores, letra, logo y piezas comunes (tarjeta, botón, campo, ventana u hoja, barra, estado vacío y silueta).
2. **Navegación:** menú, barra móvil, cuenta y rutas.
3. **Cálculos:** mes en curso, fechas de recurrencias y «Puedes gastar», con sus pruebas antes que la pantalla.
4. **Inicio y nuevo movimiento.**
5. **Movimientos.**
6. **Carteras y metas.**
7. **Recurrentes y categorías.**
8. **Portada, entrada, historial, configuración y administración.**
9. **Cierre:** retirar estilos y componentes sin uso, y actualizar `CLAUDE.md` y la guía.

### Comprobaciones

- Pruebas automáticas de «Puedes gastar»: recurrencia diaria, semanal y mensual; día 31; último día del mes; vencida sin confirmar; pausada; movimiento con fecha futura; saldo negativo, y carga incompleta.
- Se actualizan las pruebas que buscan «Nuevo egreso» y se añaden las de redirecciones y tipo inicial del formulario.
- Cada etapa pasa `npm test`, `npm run lint` y `npm run build`.
- Cada pantalla se revisa a 375, 768 y 1366 px, en claro y oscuro, sin desbordes, y con estados vacío, de carga y de error.
- Al final se recorren en navegador registro, entrada, alta de movimiento, reglas, metas y recurrentes.

## 6. Lo que confirmas al aprobar

1. **«Puedes gastar»** es el saldo menos los pagos que faltan este mes, sin contar ingresos futuros.
2. **Ingresos y Egresos se unen** en Movimientos.
3. **El inicio muestra solo el mes en curso.** Los demás periodos quedan en Movimientos.
4. **En móvil,** Recurrentes y Categorías van dentro de Movimientos, y se agrega el botón de cuenta.
5. **El color de cada categoría** queda como un punto, no en las barras.
