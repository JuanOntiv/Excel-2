# Selectores y calendarios con el diseño de la app

## Objetivo
Que ningún menú desplegable ni calendario se vea «del sistema»: el campo cerrado y lo que se abre usan el diseño de la app, en tema claro y oscuro.

## Alcance
- Las 17 listas `<select>`.
- Los 10 campos `type="date"`.
- Fuera: `Segmented`, que ya tiene diseño; cambios de backend; rangos de fechas en un solo calendario.

## Enfoques considerados
1. **Componente propio (elegido).** Igual en todos los navegadores y sin dependencias. Hay que programar teclado y accesibilidad.
2. **`appearance: base-select`.** Poco código, pero no cubre todos los navegadores ni el calendario.
3. **Librería (Radix u otra).** Accesibilidad resuelta, a cambio de dependencias que además hay que vestir.

## Diseño

### `ui/Select`
- Recibe `value`, `onChange(value)`, `options` (`{value, label}`), `disabled` y las props de `Field`.
- Cerrado: se ve como `fieldClass`, con una flecha.
- Abierto: tarjeta `bg-card` con borde `line`, esquinas redondeadas y sombra; la opción elegida lleva una marca. Con muchas opciones tiene desplazamiento.
- Teclado: flechas, Inicio, Fin, Intro, Espacio, Escape, Tab y búsqueda al teclear. Roles `combobox`, `listbox` y `option`.

### `ui/DateField`
- Campo de texto `dd/mm/aaaa`, que se puede escribir a mano, y un botón que abre el calendario.
- Calendario en español, semana de lunes a domingo, cambio de mes y año, «Hoy» y «Borrar» (esta solo si el campo es opcional).
- Teclado: flechas por días, RePág y AvPág por meses, Intro y Escape.
- El valor sigue siendo `AAAA-MM-DD`; se usan las funciones de `utils/date.tsx`.

### Comportamiento común
- El menú se pinta fuera del formulario (portal) para que las ventanas no lo recorten. Abre hacia arriba si no cabe abajo.
- Escape o un toque fuera cierran solo el menú, no la ventana que lo contiene.
- En pantallas táctiles (`pointer: coarse`) se usan los controles nativos (cambio del 2026-12-27); en el resto, los propios, con opciones de al menos 44 px.
- Los campos obligatorios siguen impidiendo guardar y muestran el error en el propio campo, porque se pierde el aviso del navegador.

## Pruebas
Pruebas nuevas para ambos componentes (teclado, Escape dentro de una ventana, fecha inválida, campo obligatorio). Se actualizan las que usan `selectOptions` o escriben fechas. Pasan `npm test`, lint y build, y se revisa en navegador en escritorio, teléfono y ambos temas.
