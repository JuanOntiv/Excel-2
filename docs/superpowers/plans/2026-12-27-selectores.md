# Selectores y calendarios Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sustituir las 17 listas `<select>` y los 10 campos `type="date"` por componentes con el diseño de la app.

**Architecture:** `ui/Popover` resuelve lo común (portal, posición, cierre). Sobre él van `ui/Select` y `ui/DateField`, que se usan dentro de `ui/Field` como hoy `fieldClass`.

**Tech Stack:** React 19, TypeScript, Tailwind v4, Vitest + Testing Library. Sin dependencias nuevas.

**Spec:** `docs/superpowers/specs/2026-12-27-selectores-design.md`

## Global Constraints

- Directorio de trabajo: `frontend/`. No se toca el backend.
- Sin commits: el árbol ya tiene cambios sin confirmar en los mismos archivos. Cada tarea termina con sus pruebas en verde.
- Solo los tokens de color (`card`, `line`, `chip`, `ink`, `muted`, `field`, `danger`) y los radios `rounded-control` / `rounded-chip`.
- Opciones, días y botones miden al menos 44 px (`min-h-11`).
- Textos en español, con «tú». Fechas visibles `dd/mm/aaaa`, valor `AAAA-MM-DD`, semana de lunes a domingo.
- Nunca `toISOString()` ni `new Date("AAAA-MM-DD")`: usar `utils/date.tsx`.
- Los hooks no se exportan desde archivos de componentes (`react-refresh`).

## Review Focus

1. Escape o Tab con el menú abierto dentro de una ventana: cierra solo el menú y el foco no salta (Tareas 1 y 2).
2. Fecha imposible o a medias (`31/02/2026`, `1/1/26`): valor `""`, aviso visible y el texto no se borra (Tarea 2).
3. Formulario con fecha obligatoria vacía: no llama a la API y muestra el error (Tarea 4).
4. Opciones que cambian o llegan tarde, o un `value` que no está en la lista: no se rompe ni cambia el valor por su cuenta (Tarea 1).
5. Menú junto al borde inferior o dentro de una ventana con desplazamiento: se ve entero, abre hacia arriba (revisión en navegador, Tarea 5).

---

### Task 1: `Popover` y `Select`

**Files:**
- Create: `src/components/ui/Popover.tsx`, `src/components/ui/Select.tsx`, `tests/select.test.tsx`, `tests/selectOption.ts`

**Interfaces:**
- Produces:
  - `Popover({ anchorRef: RefObject<HTMLElement | null>; onClose: () => void; className?: string; matchWidth?: boolean; children: ReactNode })`: portal en `document.body`, `position: fixed`, `z-[60]`; abre hacia arriba si no cabe abajo, no se sale por los lados, se recoloca con `resize` y `scroll` (captura) y llama a `onClose` con `pointerdown` fuera de él y del ancla.
  - `Select({ value: string; onChange: (value: string) => void; options: SelectOption[]; disabled?: boolean; required?: boolean; id?: string; "aria-describedby"?: string; "aria-invalid"?: true })`, con `export interface SelectOption { value: string; label: string }`.
  - `selectOption(user: UserEvent, label: string | HTMLElement, option: string): Promise<void>` en `tests/selectOption.ts`: abre el `combobox` y pulsa la opción por su texto.

El disparador es `<button type="button" role="combobox" value={value}>` con `fieldClass`, `aria-expanded`, `aria-controls`, `aria-required` y `aria-activedescendant`; el foco se queda en él. Muestra la etiqueta de la opción elegida (vacío si no está en la lista). La lista es `role="listbox"` con `max-h-72` y desplazamiento; la opción activa lleva `bg-chip` y la elegida, un icono `Check` y `aria-selected`.

- [ ] **Step 1: Escribir las pruebas** (opciones `a`/Ahorro, `b`/Comida, `c`/Casa; `Select` controlado dentro de `Field label="Cartera"`)
  - `abre y elige con el ratón`: tras `selectOption(user, "Cartera", "Comida")`, `onChange` recibe `"b"`, no hay `listbox` y el botón dice «Comida» y `toHaveValue("b")`.
  - `teclado`: con foco, `{ArrowDown}{ArrowDown}{Enter}` elige `b`; `{End}` + espacio elige `c`; `{Home}` + `{Enter}` elige `a`.
  - `búsqueda al teclear`: `cas` + `{Enter}` elige `c`.
  - `Escape y Tab cierran sin elegir`: dentro de `Dialog` con `onClose` espía, `{Escape}` quita la lista y el espía no se llama; `{Tab}` con la lista abierta la cierra y pasa al siguiente control de la ventana.
  - `toque fuera cierra`.
  - `value ausente y opciones que llegan después`: con `value="x"` y `options=[]` no falla ni llama a `onChange`; al volver a renderizar con opciones tampoco.
  - `disabled` no abre.
- [ ] **Step 2:** `npx vitest run tests/select.test.tsx` → FAIL (no existe `Select`).
- [ ] **Step 3: Implementar.** Escape llama a `preventDefault()` y `stopPropagation()` para que `Dialog` no lo reciba. La búsqueda acumula teclas durante 500 ms e ignora mayúsculas y acentos.
- [ ] **Step 4:** `npx vitest run tests/select.test.tsx` → PASS.

### Task 2: `DateField`

**Files:**
- Create: `src/components/ui/DateField.tsx`, `src/components/ui/Calendar.tsx`, `tests/dateField.test.tsx`

**Interfaces:**
- Consumes: `Popover` (Tarea 1); `parseDateOnly`, `formatDateKey`, `todayKey`.
- Produces: `DateField({ value: string; onChange: (value: string) => void; required?: boolean; disabled?: boolean; id?: string; "aria-describedby"?: string; "aria-invalid"?: true })`. `value` es `""` o `AAAA-MM-DD`.

Campo de texto (`inputMode="numeric"`, `placeholder="dd/mm/aaaa"`, barras automáticas al teclear) y botón `aria-label="Abrir calendario"`. Solo una fecha real con año de 4 cifras produce valor; lo demás produce `""`, y al salir del campo se muestra «Escribe la fecha como dd/mm/aaaa.» sin borrar el texto. Si `value` cambia desde fuera (por ejemplo «Limpiar filtros»), el texto lo sigue. `Calendar` es `role="dialog" aria-label="Calendario"`: cabecera con mes anterior/siguiente y dos `Select` para mes y año (del año actual −10 a +10, ampliado hasta incluir el del valor), rejilla `role="grid"`, cada día con `aria-label` «27 de diciembre de 2026», «Hoy» y, si no es obligatorio, «Borrar».

- [ ] **Step 1: Escribir las pruebas** (reloj fijo en 2026-12-27)
  - `muestra el valor`: `value="2026-12-01"` → el campo tiene `"01/12/2026"`.
  - `escribir a mano`: teclear `05012027` deja `05/01/2027` y `onChange` termina en `"2027-01-05"`.
  - `fechas inválidas`: `31/02/2026` y `1/1/26` + Tab → último `onChange` es `""`, aparece el aviso y el texto sigue.
  - `el texto sigue al valor`: al pasar `value=""` desde fuera, el campo queda vacío.
  - `elegir en el calendario`: abrir, pulsar «3 de diciembre de 2026» → `"2026-12-03"`, se cierra y el foco vuelve al botón.
  - `empieza en lunes`: la primera cabecera de columna es lunes.
  - `teclado`: desde el 27, `{ArrowRight}{Enter}` → `"2026-12-28"`; `{PageDown}{Enter}` → un mes después; 31 de enero + `{PageDown}` → 28 de febrero de 2027.
  - `Escape dentro de una ventana`: cierra el calendario y no llama al `onClose` del `Dialog`; `{Tab}` se queda dentro del calendario.
  - `Borrar`: está si es opcional (`""`) y no está con `required`. «Hoy» → `"2026-12-27"`.
- [ ] **Step 2:** `npx vitest run tests/dateField.test.tsx` → FAIL.
- [ ] **Step 3: Implementar.** El calendario atrapa Tab y Escape con `stopPropagation()`. Los `Select` de la cabecera abren su lista en otro portal: ese toque no debe cerrar el calendario (`Popover` ignora los toques sobre popovers abiertos después de él).
- [ ] **Step 4:** `npx vitest run tests/dateField.test.tsx tests/select.test.tsx` → PASS.

### Task 3: Sustituir las 17 listas

**Files:**
- Modify: `src/components/{transactions/TransactionFormModal,recurring/RecurringFormModal,goals/GoalFormModal,wallets/WalletRuleFormModal,categories/CategoryFormModal,movements/MovementFilters}.tsx`, `src/pages/{History,Movements,WalletDetail}.tsx`, `src/index.css` (quitar las dos reglas de `select`)
- Test: `tests/{wallets,movements,recurring,transactions}.test.tsx`

**Interfaces:**
- Consumes: `Select`, `selectOption` (Tarea 1).

- [ ] **Step 1:** Cambiar en las pruebas `user.selectOptions(...)` por `selectOption(user, ...)` con el texto visible de la opción. En `transactions.test.tsx:165`, abrir la lista y comparar los textos de `getAllByRole("option")`.
- [ ] **Step 2:** `npm test` → FAIL en esas pruebas.
- [ ] **Step 3:** Sustituir cada `<select>` por `<Select {...props} options={...} />`, con las mismas opciones en el mismo orden, incluidas las de relleno («Cargando categorías...», «Elige una categoría», «Sin categorías disponibles», «Cartera elegida»). Conservar `disabled` y `required`.
- [ ] **Step 4:** `npm test` → PASS. `grep -rn "<select" src` → sin resultados.

### Task 4: Sustituir los 10 campos de fecha

**Files:**
- Modify: los de la Tarea 3 salvo `CategoryFormModal`, `Movements` y `WalletDetail`
- Test: `tests/{transactions,dates,goals,recurring}.test.tsx`

**Interfaces:**
- Consumes: `DateField` (Tarea 2).

- [ ] **Step 1: Actualizar y añadir pruebas**
  - Las que escriben o leen fechas usan `dd/mm/aaaa` (`02/01/2026`, `01/12/2026`, `31/12/2026`); el cuerpo enviado sigue en `AAAA-MM-DD`. `dates.test.tsx` deja de buscar `input[type="date"]` y usa las etiquetas.
  - `transactions.test.tsx:301`: el botón «Abrir calendario» va después de Fecha en el orden de foco.
  - Nuevas: guardar un movimiento sin fecha muestra «Selecciona una fecha.» y no hay POST; igual en recurrencia («Fecha de inicio») y meta («Desde» y «Hasta»).
- [ ] **Step 2:** `npm test` → FAIL en esas pruebas.
- [ ] **Step 3:** Sustituir cada campo por `<DateField {...props} />`. En los tres formularios con fecha obligatoria, validar antes de enviar y pasar el error al `Field` correspondiente.
- [ ] **Step 4:** `npm test` → PASS. `grep -rn 'type="date"' src` → sin resultados.

### Task 5: Verificación y notas

**Files:**
- Modify: `CLAUDE.md` (mapa de `components/ui/`), `docs/TODO.md`

- [ ] **Step 1:** `npm test && npm run lint && npm run build` → sin errores.
- [ ] **Step 2:** En el navegador (`docker compose`), a 390 px y 1280 px, en claro y oscuro: abrir una lista y un calendario en Movimientos, en el formulario de movimiento, en «Filtros» del teléfono y en Historial. Nada recortado, abre hacia arriba cuando no cabe.
- [ ] **Step 3:** Documentar `Select`, `DateField` y `Popover`; anotar que no se usan `<select>` ni `type="date"`.
