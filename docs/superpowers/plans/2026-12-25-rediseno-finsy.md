# Rediseño de Finsy: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la apariencia, la navegación y los textos de toda la app web por el diseño aprobado, con «¿cuánto puedo gastar?» como respuesta principal.

**Architecture:** Primero se crean tokens y piezas comunes que conviven con los estilos actuales; después cada pantalla migra por separado y al final se borran los viejos. Los cálculos nuevos son funciones puras en `store/`, alimentadas por los stores actuales. No cambian el backend, la API ni los stores.

**Tech Stack:** React 19, TypeScript 6, Vite 8, Tailwind CSS v4, Zustand 5, Recharts 3, React Router 7, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-25-rediseno-finsy-design.md`. Maqueta: <https://claude.ai/artifact/CPncnaH27Pf2EisAizrLLe>, página «Negro y lima + vino y dorado».

## Global Constraints

- Leer `CLAUDE.md` antes de empezar. Nunca adivinar campos: consultar `frontend/src/types/index.ts`.
- No tocar `backend/`, `frontend/src/api/` ni el comportamiento de los cinco stores.
- No añadir dependencias.
- Los componentes leen de `store/` y `hooks/`; no llaman a `api/` para movimientos, carteras, categorías, metas ni recurrentes. Excepción actual: `exportTransactions`.
- Ningún total se muestra hasta que `transactionsStore.status === "ready"`. Los que usan recurrencias esperan también a `recurringStore.status === "ready"`.
- El avance de metas viene del servidor. Las carteras se filtran por `wallet_ids`; General incluye todo.
- Fechas y moneda solo con `utils/date.tsx`. Prohibido `toISOString()` para «hoy» y `new Date("YYYY-MM-DD")` para mostrar.
- `src/brand.ts` no puede tener imports.
- Sin rosa, flores ni tarjetas pastel. Texto negro sobre lima y dorado. Lima y dorado nunca son texto sobre blanco. Vino no se usa en gráficas sobre oscuro ni como color de error.
- Textos en español, de tú. «Movimientos», «Entró», «Salió», «Recurrentes», «Registrar ahora».
- Controles de al menos 44 px, foco visible, nombre accesible en cada botón de icono y contraste AA.
- Radios: tarjeta 28 px (26 en móvil), botón 16, ficha 12. Separación 16 px (12 en móvil); interior 24 px (20 en móvil).
- Los hooks de contexto se importan de `*ContextValue.ts`. Un archivo `.tsx` de componente solo exporta componentes.
- Trabajar en la rama `feat/rediseno`. No hacer push ni fusionar en `main` sin permiso: todavía actualiza el despliegue. No incluir `ci/terraform/` ni `ci/Jenkinsfile.trash/` en ningún commit.
- Los mensajes de commit terminan con `Co-Authored-By: Claude Sonnet 5.6 <noreply@anthropic.com>`.
- «Comprobación completa» significa, desde `frontend/`: `npm test && npm run lint && npm run build`, los tres sin errores.

## Review Focus

1. **Más de 500 movimientos cargando por lotes:** se ve una silueta, nunca un total parcial (tarea 5).
2. **Usar la app de noche en México, cuando en UTC ya es mañana:** «hoy», el mes y los días restantes siguen la fecha local (tarea 3).
3. **Cambiar de Salió a Entró con una categoría ya elegida:** no se envía una categoría del otro tipo (tarea 6).
4. **Recurrencia diaria con muchos meses de atraso:** se cuentan todas las fechas y el cálculo termina (tarea 3).
5. **Montos de siete cifras y nombres muy largos a 375 px:** no hay desborde ni cifras cortadas (tareas 2 y 5).

## Mapa de archivos

| Archivo en `frontend/src/` | Responsabilidad |
|---|---|
| `index.css`, `components/brand/Logo.tsx` | Tokens y marca |
| `components/ui/` | `Card`, `Button`, `Field`, `Dialog`, `ProgressBar`, `Segmented`, `Skeleton`, `EmptyState`, `ErrorState`, `PageHeader` |
| `store/monthSelectors.ts` | Cálculos del mes y «Puedes gastar» |
| `components/layout/` | `Sidebar`, `BottomNav`, `MobileHeader`, `AccountMenu`, `MovementsTabs`, `navItems.ts` |
| `context/NewMovementContext.tsx` + `NewMovementContextValue.ts` | Abrir el formulario desde cualquier pantalla |
| `components/home/` | Tarjetas del inicio |
| `components/movements/` | Resumen, filtros y lista por día |
| `components/charts/` | `TimeBarChart` y `CategoryBars` |
| `components/categories/CategoryMark.tsx`, `utils/categoryIcon.ts` | Icono o inicial, y punto de color |

---

### Task 1: Tokens, letra y marca

**Files:**
- Modify: `frontend/src/index.css`, `frontend/index.html`, `frontend/src/brand.ts`, `frontend/src/components/brand/Logo.tsx`
- Create: `frontend/public/favicon.svg`
- Test: `frontend/tests/brand.test.tsx`

**Interfaces:**
- Produces: utilidades Tailwind `canvas`, `card`, `ink`, `muted`, `line`, `track`, `chip`, `hero`, `lime`, `wine`, `gold`, `bar`, `income`, `danger`, `field`, `on-accent`, `chart` (con `bg-`, `text-`, `border-`, `fill-`); `rounded-card`, `rounded-control`, `rounded-chip`. `Logo({ size?: number; className?: string })` y `Wordmark({ className?: string })` conservan su firma.

- [ ] **Step 1: Crear la rama y verificar la base**

Run: `git switch -c feat/rediseno && cd frontend && npm ci` y luego la comprobación completa.
Expected: todo pasa. Si algo falla, detenerse e informar.

- [ ] **Step 2: Commit de los documentos**

```bash
git add docs/superpowers && git commit -m "docs: add Finsy redesign spec and plan"
```

- [ ] **Step 3: Escribir la prueba**

```tsx
test("la marca se llama Finsy y el logo tiene nombre accesible", () => {
  render(<><Logo /><Wordmark /></>);
  expect(APP_NAME).toBe("Finsy");
  expect(screen.getByRole("img", { name: "Finsy" }).tagName).toBe("svg");
  expect(screen.getByText("finsy")).toBeInTheDocument();
});
```

- [ ] **Step 4: Ejecutarla**

Run: `npx vitest run tests/brand.test.tsx`. Expected: FAIL (`FINSY`).

- [ ] **Step 5: Implementar los tokens**

Definir los valores como variables en `:root` y `.dark`, y exponerlos con `@theme inline`, de modo que `bg-card` cambie de tema sin `dark:`. Conservar los tokens viejos hasta la tarea 12.

| Token | Claro | Oscuro |
|---|---|---|
| canvas | `#f1f2f2` | `#0f1012` |
| card | `#ffffff` | `#1b1d20` |
| ink | `#17191c` | `#f3f4f4` |
| muted | `#585d68` | `#a9adb3` |
| line | `#e6e6e3` | `#303338` |
| track | `#e9e9e6` | `#383b41` |
| chip | `#ededea` | `#303338` |
| hero | `#17191c` | `#2a2e34` |
| lime | `#c4ee3d` | `#c4ee3d` |
| wine | `#6a1828` | `#741c2d` |
| gold | `#e9b03c` | `#e9b03c` |
| bar | `#b9bdc4` | `#5b6068` |
| income | `#17693f` | `#7fd3a4` |
| danger | `#b3261e` | `#ff9d8f` |
| field | `#868b94` | `#7a808a` |
| on-accent | `#17191c` | `#17191c` |
| chart (barra resaltada) | `#6a1828` | `#c4ee3d` |

`--font-sans`, `--font-display` y `--font-brand` pasan a «Plus Jakarta Sans»; `index.html` carga solo esa familia (400 a 800), con `lang="es"` y `favicon.svg`. Añadir una regla global de foco visible y otra de `prefers-reduced-motion`.

- [ ] **Step 6: Implementar la marca**

`APP_NAME = "Finsy"`. `Wordmark` muestra el nombre en minúsculas. `Logo` es un SVG de 38×38 con fondo `hero` (radio 11) y tres barras de 5 px: `x=9 y=20 h=9` blanca, `x=16.5 y=14.5 h=14.5` blanca, `x=24 y=9 h=20` lima. Desaparece el respaldo de imagen rota. `favicon.svg` repite el dibujo.

- [ ] **Step 7: Verificar y hacer commit**

Comprobación completa. Commit: `frontend: add redesign tokens and brand`.

---

### Task 2: Piezas comunes

**Files:**
- Create: `frontend/src/components/ui/{Card,Button,Field,Dialog,ProgressBar,Segmented,Skeleton,EmptyState,ErrorState,PageHeader}.tsx`, `frontend/src/components/ui/fieldClass.ts`
- Modify: `frontend/src/context/ConfirmContext.tsx`, `frontend/src/components/ui/Toaster.tsx`, `frontend/src/utils/date.tsx`
- Test: `frontend/tests/ui.test.tsx`

**Interfaces:**
- Produces:

```ts
Card({ tone?: "plain"|"hero"|"lime"|"wine"|"gold"; as?: "section"|"article"|"div"; className?; children })
Button({ variant?: "primary"|"secondary"|"danger"|"ghost"; icon?: ReactNode; ...ButtonHTMLAttributes })
Field({ label: string; hint?: string; error?: string; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => ReactNode })
fieldClass: string
Dialog({ title: string; onClose: () => void; children })   // hoja inferior bajo 768 px, ventana desde 768
ProgressBar({ value: number; label: string; tone?: "lime"|"ink"|"wine" })  // limita value a 0..100
Segmented<T extends string>({ label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void })
Skeleton({ className?: string; label?: string })            // role="status", label por defecto "Cargando"
EmptyState({ title: string; text?: string; action?: ReactNode })
ErrorState({ message: string; onRetry: () => void })        // botón "Reintentar"
PageHeader({ title: string; subtitle?: string; actions?: ReactNode })
formatCurrencyShort(amount: number): string                 // utils/date.tsx; omite centavos solo si son cero
```

- [ ] **Step 1: Escribir las pruebas**

```tsx
test("formatCurrencyShort", () => {
  expect(formatCurrencyShort(8420)).toBe("$8,420");
  expect(formatCurrencyShort(8420.5)).toBe("$8,420.50");
  expect(formatCurrencyShort(-1234567.89)).toBe("-$1,234,567.89");
});
test("ProgressBar limita el valor", () => {
  render(<ProgressBar value={140} label="Avance" />);
  expect(screen.getByRole("progressbar", { name: "Avance" })).toHaveAttribute("aria-valuenow", "100");
});
test("Field enlaza etiqueta y error", () => {
  render(<Field label="Monto" error="Falta el monto">{(p) => <input {...p} />}</Field>);
  expect(screen.getByLabelText("Monto")).toHaveAccessibleDescription("Falta el monto");
});
```

Añadir, con estos nombres y aserciones:
- `Dialog enfoca, atrapa el foco y cierra con Escape`: `getByRole("dialog", { name })` contiene `document.activeElement` al abrir; Tab desde el último control vuelve al primero; Escape llama a `onClose` una vez; al desmontar, el foco vuelve al botón que lo abrió.
- `Segmented avisa el cambio`: un clic en «Entró» llama a `onChange("income")`, y la opción activa tiene `aria-pressed="true"`.
- `la confirmación usa el verbo recibido`: `confirm({ message, tone: "danger", confirmLabel: "Eliminar" })` muestra el botón «Eliminar» y resuelve `true`.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/ui.test.tsx`. Expected: FAIL por módulos inexistentes.
- [ ] **Step 3: Implementar las piezas.** `Dialog` usa `div role="dialog" aria-modal`, porque jsdom no implementa `<dialog>`. `Button` primario: `hero` con texto blanco en claro y `lime` con `on-accent` en oscuro. `Card` incluye `min-w-0` y `overflow-wrap: anywhere`.
- [ ] **Step 4: Migrar `ConfirmContext` y `Toaster`** a las piezas y tokens nuevos sin cambiar su API. El foco inicial de la confirmación sigue en Cancelar.
- [ ] **Step 5: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: add shared UI components`.

---

### Task 3: Cálculos del mes y «Puedes gastar»

**Files:**
- Create: `frontend/src/store/monthSelectors.ts`, `frontend/src/hooks/useMonthOverview.ts`
- Test: `frontend/tests/monthSelectors.test.ts`

**Interfaces:**
- Consumes: `summarize`, `byPeriod` de `store/selectors.ts`; `todayKey`, `parseDateOnly`, `formatDateKey` de `utils/date.tsx`.
- Produces (todas las fechas son `YYYY-MM-DD`; `today` se pasa siempre como argumento):

```ts
interface UpcomingPayment { id: string; name: string; amount: number; date: string; source: "recurring" | "transaction" }
interface Spendable { balance: number; upcoming: number; available: number; daysLeft: number; perDay: number | null }
monthRange(today: string): PeriodRange                      // del día 1 a today
monthEnd(today: string): string
advanceDate(date: string, frequency: RecurringFrequency): string
upcomingPayments(recurring: RecurringTransaction[], transactions: Transaction[], today: string): UpcomingPayment[]  // por fecha
spendable(transactions: Transaction[], payments: UpcomingPayment[], today: string): Spendable
dailyExpenses(transactions: Transaction[], today: string): { date: string; total: number }[]   // un elemento por día, con ceros
weeklyExpenses(transactions: Transaction[], today: string): { label: string; total: number }[] // 1–7, 8–14, 15–21, 22–28, 29–fin
expensesByCategory(transactions: Transaction[]): { categoryId: string; total: number }[]       // descendente
useMonthOverview(): { status: "loading" | "ready" | "error"; error: string | null; retry: () => void; data: MonthOverview | null }
interface MonthOverview { today: string; hasTransactions: boolean; income: number; expenses: number; spendable: Spendable; payments: UpcomingPayment[];
  topIncome: Transaction[]; days: { date: string; total: number }[]; weeks: { label: string; total: number }[];
  categories: { categoryId: string; total: number }[]; recent: Transaction[] }
```

- [ ] **Step 1: Escribir las pruebas**

Con ayudantes `tx(over)` y `rec(over)` que completan un objeto válido:

```ts
const today = "2026-12-24";
test("ejemplo aprobado", () => {
  const txs = [tx({ type: "income", amount: 26160, date: "2026-12-15" }), tx({ amount: 13260, date: "2026-12-20" })];
  const pays = upcomingPayments([rec({ amount: 599, next_execution: "2026-12-26" }), rec({ amount: 3881, next_execution: "2026-12-28" })], txs, today);
  expect(spendable(txs, pays, today)).toEqual({ balance: 12900, upcoming: 4480, available: 8420, daysLeft: 8, perDay: 1052.5 });
});
test.each([
  ["Daily", "2026-12-24", "2026-12-25"], ["Weekly", "2026-12-24", "2026-12-31"], ["Biweekly", "2026-12-24", "2027-01-07"],
  ["Monthly", "2027-01-31", "2027-02-28"], ["Monthly", "2028-01-31", "2028-02-29"], ["Monthly", "2026-12-24", "2027-01-24"],
  ["Yearly", "2027-12-24", "2028-12-23"],
] as const)("advanceDate %s %s", (f, from, to) => expect(advanceDate(from, f)).toBe(to));
```

El último caso replica al servidor, que suma 365 días. Añadir:
- diaria con próxima el 24: 8 pagos; semanal el 24: 2 pagos (24 y 31).
- diaria con `next_execution` `2025-12-24`: 373 pagos.
- vencida sin confirmar (`2026-12-20`, mensual): cuenta una vez, con su fecha original.
- pausada, cancelada, `is_active: false` y de tipo ingreso: `[]`.
- gasto con fecha `2026-12-30`: cuenta en `upcoming` y no en `balance`; ingreso del 30: en ninguno; gasto de `2027-01-02`: en ninguno.
- disponible negativo: `perDay` es `null`; disponible cero: `perDay` es `0`.
- `today = "2026-12-31"`: `daysLeft` es `1`.
- montos `0.1 + 0.2` como gastos: suma `0.3`, redondeada a centavos.
- con el reloj en `2026-12-24T03:17:00Z` y `TZ=America/Mexico_City`, `useMonthOverview` usa `2026-12-23`.
- `useMonthOverview` devuelve `loading` y `data: null` si transacciones está en `partial`, o si recurrentes no está en `ready`; `error` si cualquiera falla.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/monthSelectors.test.ts`. Expected: FAIL por módulo inexistente.
- [ ] **Step 3: Implementar.** `advanceDate` replica `_advance_date` de `backend/app/services/recurring_transactions.py`. Cortar siempre las fechas a 10 caracteres. Las ocurrencias van desde `next_execution` hasta `monthEnd(today)`. `recent` son los cuatro movimientos más recientes hasta hoy, de cualquier mes. `topIncome` son como máximo los cuatro ingresos más altos del mes. `income` y `expenses` van del día 1 a hoy. `retry` refresca los stores en error.
- [ ] **Step 4: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: add month overview calculations`.

---

### Task 4: Navegación y rutas

**Files:**
- Create: `frontend/src/components/layout/{AccountMenu,MovementsTabs}.tsx`, `frontend/src/components/layout/navItems.ts`, `frontend/src/pages/Movements.tsx`
- Modify: `frontend/src/components/layout/{AppShell,Sidebar,BottomNav,MobileHeader}.tsx`, `frontend/src/App.tsx`, `frontend/src/components/notifications/NotificationBell.tsx`
- Delete: `frontend/src/pages/{Income,Expenses}.tsx`
- Test: `frontend/tests/navigation.test.tsx`

**Interfaces:**
- Consumes: `Dialog`, `Segmented`; `useMonthOverview` para la tarjeta de ánimo.
- Produces: `/movements`, con `?type=income|expense`; cualquier otro valor equivale a Todo. `MovementsTabs()` se ve solo bajo 768 px y enlaza a `/movements`, `/recurring` y `/categories`. `AccountMenu({ placement: "sidebar" | "sheet" })`.

- [ ] **Step 1: Escribir las pruebas**
- `/income` termina en `/movements?type=income` y `/expenses` en `/movements?type=expense`, reemplazando la entrada del historial.
- La barra móvil tiene exactamente Inicio, Movimientos, Carteras y Metas, más el botón «Nuevo movimiento».
- El botón «Cuenta» abre un diálogo con Historial, Configuración, el cambio de tema y Cerrar sesión. «Administración» aparece solo con `is_admin: true`.
- Una notificación `transaction_expense` navega a `/movements?type=expense`.
- La tarjeta de ánimo dice «Vas bien» y «Guardaste $7,740 en diciembre.» con entradas de 21,000 y salidas de 13,260. Con la diferencia negativa dice «Ojo con el ritmo» y «Salieron $X más de los que entraron.». Sin movimientos en el mes o sin datos listos, no aparece.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/navigation.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Menú de 220 px desde 1100 px, solo iconos (con `aria-label` y `title`) entre 768 y 1099, y barra inferior por debajo. Se retira el botón para contraer. Movimientos queda activo en móvil también en `/recurring` y `/categories`. La barra respeta `safe-area-inset-bottom`. `Movements.tsx` muestra por ahora `TransactionsView` con el tipo de la URL, o `expense` en Todo; la tarea 7 la sustituye. El botón «+» queda conectado en la tarea 6; hasta entonces navega a `/movements`.
- [ ] **Step 4: Restilizar `NotificationBell`:** panel en escritorio, `Dialog` en móvil y punto dorado en las no leídas. Título: «Avisos».
- [ ] **Step 5: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign navigation and unify movement routes`.

---

### Task 5: Inicio

**Files:**
- Create: `frontend/src/components/home/{SpendableCard,MonthStatCard,MonthRhythm,TopCategories,LatestMovements,GoalCard,UpcomingCard}.tsx`, `frontend/src/components/categories/CategoryMark.tsx`, `frontend/src/utils/categoryIcon.ts`
- Rewrite: `frontend/src/pages/Dashboard.tsx`
- Delete: `frontend/src/components/dashboard/{MonthlyTrendChart,ExpenseDonut,panels}.tsx`
- Test: `frontend/tests/dashboard.test.tsx`

**Interfaces:**
- Consumes: `useMonthOverview`, piezas de la tarea 2, `categoryColor(id, color)`.
- Produces: `categoryIcon(category: Category): LucideIcon | null`, que devuelve icono solo si `user_id === null` y el nombre es uno de los 14 de `backend/app/scripts/seed_categories.py`. `CategoryMark({ category?: Category; size?: number })` muestra el icono o la inicial, con el punto de color. `nearestGoal(goals: GoalProgress[]): GoalProgress | null` en `store/monthSelectors.ts`: activa y con `end_date` más próxima.

- [ ] **Step 1: Escribir las pruebas**
- Con los datos del ejemplo se ven «$8,420», «Tienes $12,900», «Por pagar $4,480» y «$1,052.50 al día».
- Disponible de −500: «Te faltan $500 para cubrir tus pagos», sin «al día».
- Transacciones en `partial`: hay `role="status"` y ningún texto que empiece con `$`.
- Transacciones en `error`: «Reintentar» llama a `refresh`.
- Sin movimientos: «Anota tu primer movimiento» y enlaces a `/recurring` y `/goals`.
- Sin metas: «Ponle nombre a tu ahorro». Sin pagos: «Nada por pagar este mes».
- Movimientos solo de meses anteriores: «Lo último» los muestra.
- La gráfica de ritmo tiene `role="img"` y su nombre menciona el gasto de hoy y el día más alto.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/dashboard.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar las tarjetas** con el contenido de la sección 4.2 del diseño. Las barras son elementos HTML, sin Recharts. En el ritmo, hoy va en `gold` con la etiqueta «Hoy»; los dos días más altos distintos de hoy, en `chart`; el resto, en `bar`. La barra de «Puedes gastar» representa `available / balance`.
- [ ] **Step 4: Componer la cuadrícula.** Escritorio: filas 6-3-3, 7-5 y 6-3-3 sobre 12 columnas. Móvil: Puedes gastar, Entró y Salió, Lo que viene, Lo último, ritmo, meta y categorías. El orden del DOM es el de móvil y en escritorio se ubican con `grid-area`. Las cifras grandes usan `clamp()` y caben con `$1,234,567.89` a 375 px.
- [ ] **Step 5: Revisar en navegador** a 375, 768 y 1366 px, en ambos temas y contra la maqueta: `document.documentElement.scrollWidth` no supera `innerWidth`.
- [ ] **Step 6: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign home around spendable money`.

---

### Task 6: Nuevo movimiento desde cualquier pantalla

**Files:**
- Create: `frontend/src/context/NewMovementContext.tsx`, `frontend/src/context/NewMovementContextValue.ts`
- Rewrite: `frontend/src/components/transactions/TransactionFormModal.tsx`
- Modify: `AppShell.tsx`, `BottomNav.tsx`, `Dashboard.tsx`, `TransactionsView.tsx`
- Test: `frontend/tests/transactions.test.tsx`, `frontend/tests/dates.test.tsx`

**Interfaces:**
- Produces:

```ts
useNewMovement(): { openCreate: (o?: { type?: TransactionType; walletId?: string | null }) => void; openEdit: (t: Transaction) => void }
TransactionFormModal({ initialType: TransactionType; categories; wallets; defaultWalletId: string | null; transaction: Transaction | null; onClose;
  onSubmit: (p: { name; description?; amount; date; category_id; wallet_id: string | null; type: TransactionType }) => Promise<void> })
```

- [ ] **Step 1: Adaptar las pruebas actuales** a etiquetas (`getByLabelText("Concepto")`, `"Monto"`, `"Fecha"`, `"Categoría"`, `"Cartera"`) en vez de posiciones, y añadir:
- `openCreate()` abre con «Salió» marcado; `openCreate({ type: "income" })`, con «Entró».
- Con «Comida» elegida, cambiar a Entró y guardar envía `type: "income"` y una categoría de tipo `income` o `both`.
- Al editar, los botones de tipo están deshabilitados y el PATCH no incluye `type`.
- Doble clic en Guardar: una sola petición.
- Se conservan las pruebas de monto cero, `wallet_id: null` explícito y error con datos intactos.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/transactions.test.tsx tests/dates.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** con `Dialog` y `Field`. Orden: tipo, monto, concepto, categoría, fecha, cartera, descripción. El proveedor vive en `AppShell` y usa `transactionsStore.create` y `update`. Avisos: «Movimiento guardado» y «Movimiento actualizado». Conectar el «+» móvil y los botones «Nuevo movimiento».
- [ ] **Step 4: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: add movements from any screen`.

---

### Task 7: Movimientos

**Files:**
- Create: `frontend/src/components/movements/{MovementsSummary,MovementFilters,MovementList}.tsx`, `frontend/src/components/charts/CategoryBars.tsx`, `frontend/src/components/common/ExportMenu.tsx`, `frontend/src/hooks/useMovements.ts`
- Rewrite: `frontend/src/pages/Movements.tsx`, `frontend/src/components/charts/TimeBarChart.tsx`
- Delete: `frontend/src/components/transactions/{TransactionsView,TransactionFilters}.tsx`, `frontend/src/hooks/{useTransactionsByType,useAllTransactionsByType}.tsx`
- Test: `frontend/tests/movements.test.tsx`

**Interfaces:**
- Consumes: `useNewMovement`, `MovementsTabs`, `CategoryMark`, `applyFilters`, `useSelectedWallet`.
- Produces:

```ts
useMovements(type: TransactionType | "all", period: Period, walletId: string | null):
  { status: "loading"|"ready"|"error"; error: string|null; inPeriod: Transaction[]; previous: Transaction[] | null; all: Transaction[] }
MovementList({ transactions; categories; onEdit?; onDelete? })            // agrupa por día, 20 por página
MovementFilters({ filters: TxFilters; onChange; categories; resultCount: number; totalCount: number })
CategoryBars({ transactions; categories; title: string; limit?: number })
TimeBarChart({ transactions; period; title?: string; compare?: boolean })  // compare: Entró y Salió
ExportMenu({ onExport: (format: "csv" | "xlsx") => Promise<void> })
```

- [ ] **Step 1: Escribir las pruebas**
- Todo muestra ingresos y gastos; elegir Entró cambia la URL a `?type=income` y oculta los gastos.
- Cambiar el periodo cambia el resumen y no la lista «Todo tu historial».
- Dos movimientos del mismo día quedan bajo un solo encabezado de fecha.
- Un ingreso se ve como `+$9,500.00` y un gasto como `−$135.00`.
- Una cartera recordada que ya no existe vuelve a «General».
- Exportar con tipo Todo llama a `exportTransactions` sin `type`; con cartera y categoría, las incluye junto con el rango del periodo.
- Eliminar pide confirmación con el botón «Eliminar»; cancelar no llama a `remove`.
- En `partial` no se muestran totales.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/movements.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** según la sección 4.3 del diseño. Bajo 768 px los filtros van en `Dialog`, con el número de filtros activos en el botón. Mover a `tests/movements.test.tsx` la prueba de «abre creación y edición desde la vista compartida» de `transactions.test.tsx`, montando `Movements` dentro del proveedor. `TransactionTable` se conserva hasta la tarea 8.
- [ ] **Step 4: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: merge income and expenses into movements`.

---

### Task 8: Carteras

**Files:**
- Rewrite: `frontend/src/pages/{Wallets,WalletDetail}.tsx`, `frontend/src/components/wallets/{WalletFormModal,WalletRulesPanel,WalletRuleFormModal}.tsx`
- Create: `frontend/src/components/wallets/describeRule.ts`
- Delete: `frontend/src/components/transactions/TransactionTable.tsx`, `frontend/src/components/dashboard/SummaryCard.tsx`
- Test: `frontend/tests/wallets.test.tsx`

**Interfaces:**
- Consumes: `MovementList`, `MovementFilters`, `CategoryBars`, `TimeBarChart`, `ExportMenu`, `summarize`, `byWallet`, `monthRange`.
- Produces: `describeRule(rule: WalletRule, categories: Category[]): string`.

- [ ] **Step 1: Escribir las pruebas**
- General muestra el saldo de todos los movimientos aunque ninguno la incluya en `wallet_ids`. No ofrece Eliminar ni reglas.
- Un movimiento con `wallet_id: null` y `wallet_ids: ["viaje"]` suma en Viaje.
- Se lee «Un movimiento puede estar en varias carteras, así que sus saldos no se suman».
- `describeRule`: `Si el concepto dice "Netflix", va aquí`; `Si la categoría es Comida, va aquí`; `Si es dinero que entró, va aquí`; `Si la fecha es del 1 ene 2026 al 31 ene 2026, va aquí`; `Si el monto está entre $100.00 y $500.00, va aquí`. Con un solo límite: `desde`, `hasta`, `de al menos` o `de máximo`.
- Crear, editar o eliminar una regla llama a `transactionsStore.refresh`.
- Una cartera inexistente muestra «No encontramos esta cartera» y un enlace a Carteras.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/wallets.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** según la sección 4.5. La tarjeta es un enlace y sus acciones quedan fuera de él. Conservar `reloadAfterRuleChange` y el bloqueo de `rule_type` al editar.
- [ ] **Step 4: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign wallets`.

---

### Task 9: Metas

**Files:**
- Rewrite: `frontend/src/pages/Goals.tsx`, `frontend/src/components/goals/GoalFormModal.tsx`
- Create: `frontend/src/components/goals/{GoalItem.tsx,goalView.ts}`
- Modify: `frontend/src/components/home/GoalCard.tsx`
- Test: `frontend/tests/goals.test.tsx`

**Interfaces:**
- Produces: `goalView(goal: GoalProgress): { state: "progress"|"reached"|"exceeded"|"closed"; caption: string; barTone: "lime"|"ink"|"wine" }`, usado también en el inicio.

- [ ] **Step 1: Escribir las pruebas**
- Ahorro al 70 % con `is_on_track: false`: `state` es `progress`, texto «Te faltan $1,500» y ningún elemento con clase `text-danger`.
- Límite con `remaining: 300`: «Te quedan $300»; con `remaining: -200`: `exceeded` y «Te pasaste por $200».
- `can_close: true`: se ven «Cerrar meta» y «Dejarla abierta»; la segunda oculta el aviso solo durante la visita y no llama a la API.
- `achieved`, `failed` y `cancelled` están en «Metas anteriores», plegada al inicio.
- Un avance de ahorro negativo muestra la barra en 0.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/goals.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** según la sección 4.6. No recalcular `current_amount`, `percentage` ni `can_close`. Si falla el cierre, conservar `revalidate()` y el aviso actual.
- [ ] **Step 4: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign goals`.

---

### Task 10: Recurrentes y categorías

**Files:**
- Rewrite: `frontend/src/pages/{Recurring,Categories}.tsx`, `frontend/src/components/recurring/{PendingConfirmationBanner,RecurringFormModal}.tsx`, `frontend/src/components/transactions/CategoryFormModal.tsx` (mover a `components/categories/`)
- Create: `frontend/src/components/recurring/RecurringList.tsx`, `frontend/src/utils/categoryPalette.ts`
- Delete: `frontend/src/components/recurring/{RecurringTable,StatusBadge}.tsx`
- Modify: `frontend/src/utils/categoryColor.ts`, `frontend/src/components/common/{ColorPicker,ColorPickerButton}.tsx`
- Test: `frontend/tests/recurring.test.tsx`, `frontend/tests/categories.test.tsx`, `frontend/tests/dates.test.tsx`

**Interfaces:**
- Consumes: `upcomingPayments`, `useRecurring`, `CategoryMark`, `MovementsTabs`.
- Produces: `CATEGORY_PALETTE: readonly string[]` = `#2563eb, #0f766e, #dc2626, #7c3aed, #f59e0b, #059669, #9a3412, #78716c`, usada por el selector y por el respaldo. `RecurringList` recibe las mismas props que tenía `RecurringTable`.

- [ ] **Step 1: Escribir las pruebas de recurrentes**
- «Confirmar» y «Omitir» llaman a `resolvePending(id, next_execution, false | true)` con la fecha mostrada.
- El total de «Lo que falta este mes» coincide con la suma de `upcomingPayments`.
- Se agrupan en Activas, Pausadas y Canceladas; una pausada ofrece Reanudar y Cancelar.
- Al editar, tipo, frecuencia y fecha de inicio están deshabilitados.
- Adaptar en `dates.test.tsx` la prueba de `RecurringTable` a `RecurringList`: la próxima ejecución conserva su día.

- [ ] **Step 2: Escribir las pruebas de categorías**
- «De Finsy» no ofrece Editar ni Eliminar; «Tuyas», sí. Ambas ofrecen Ocultar.
- «Mostrar ocultas» muestra las que tienen `is_hidden: true`.
- `CATEGORY_PALETTE` no contiene `#ec4899`; una categoría con `color: "#ec4899"` guardado lo conserva.
- Una categoría propia llamada «Comida» muestra su inicial; la de Finsy, su icono.

- [ ] **Step 3: Ejecutarlas.** Run: `npx vitest run tests/recurring.test.tsx tests/categories.test.tsx tests/dates.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implementar** según las secciones 4.7 y 4.8. Conservar la espera de 400 ms al cambiar color y el `refresh()` cuando falla `resolvePending`. «Registrar ahora» sustituye a «Ejecutar ahora». Mostrar `MovementsTabs` en ambas páginas.
- [ ] **Step 5: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign recurring and categories`.

---

### Task 11: Portada, entrada, historial, configuración y administración

**Files:**
- Create: `frontend/src/components/layout/AuthLayout.tsx`, `frontend/src/components/common/ThemeToggle.tsx`
- Rewrite: `frontend/src/pages/{Landing,Login,Register,History,Settings,Admin,NotFound}.tsx`, `frontend/src/components/admin/AccountRecoveryModal.tsx` (solo presentación)
- Test: `frontend/tests/login.test.tsx`, `frontend/tests/public.test.tsx`, `frontend/tests/account.test.tsx`

**Interfaces:**
- Produces: `AuthLayout({ title: string; children })`, `ThemeToggle()`.

- [ ] **Step 1: Escribir las pruebas**
- Portada: titular «Tu dinero, a tu ritmo», «Datos de ejemplo», enlaces a `/login` y `/register`. No contiene «tuyo de verdad».
- `login.test.tsx` sigue pasando con las mismas etiquetas: «Correo», «Contraseña», «Iniciar sesión».
- Registro: sin token válido en `#token=`, los modos confirmar y recuperar muestran «Solicita un enlace nuevo.» al enviar.
- Configuración: existe «Cuenta y sesiones» y no «Zona de peligro»; desactivar sigue pidiendo contraseña.
- Historial agrupa por día. Página inexistente: «Aquí no hay nada» y enlace a `/dashboard`.

- [ ] **Step 2: Ejecutarlas.** Run: `npx vitest run tests/login.test.tsx tests/public.test.tsx tests/account.test.tsx`. Expected: FAIL solo en lo nuevo.
- [ ] **Step 3: Migrar la presentación** según las secciones 4.1, 4.9 y 4.10. No cambiar manejadores, llamadas, captcha, avisos de sesión ni validaciones. La portada reproduce la maqueta y sus cifras; la tarjeta de «Puedes gastar» dice «Lo que ves ya descuenta tus pagos fijos.».
- [ ] **Step 4: Revisar el diff** de `Login`, `Register` y `Settings`: las funciones `handle*` no cambian.
- [ ] **Step 5: Verificar y hacer commit.** Comprobación completa. Commit: `frontend: redesign public and account pages`.

---

### Task 12: Limpieza, recorrido y documentación

**Files:**
- Modify: `frontend/src/index.css`, `docs/Claude Context.md`, `docs/Project Guide.md`, `docs/TODO.md`
- Delete: `frontend/src/components/brand/logo.png`, `frontend/public/favicon.png` y los archivos sin referencias que confirme el paso 1

- [ ] **Step 1: Buscar restos**

Run, desde `frontend/`: `grep -rnE 'surface-|ink-(light|dark|muted)|line-(light|dark)|accent2?(-soft|-dark)?\b|(amber|violet|red|green|gray|slate|pink)-[0-9]|Fraunces|Bricolage|logo\.png' src index.html`
Expected: nada, salvo `on-accent`. Migrar lo que aparezca y borrar después los tokens viejos. Antes de borrar `App.css`, `src/assets/`, `ui/button_dark.tsx` o `pages/a.txt`, confirmar que nada los importa y leer su contenido; si alguno tiene algo que no sea plantilla o código muerto, preguntar.

- [ ] **Step 2: Buscar textos viejos**

Run: `grep -rnE 'Egresos|egreso|Transacciones|Ejecutar ahora|Zona de peligro|FINSY' src`
Expected: solo comentarios o mensajes del servidor.

- [ ] **Step 3: Recorrido en navegador**

Levantar la app con PostgreSQL y buzón desechables, nunca con datos que deban conservarse. Recorrer registro, entrada, alta y edición de movimientos, cartera con regla, meta, recurrencia pendiente, descarga, tema y cierre de sesión. Revisar cada pantalla a 375, 768 y 1366 px, en claro y oscuro, sin desborde horizontal ni errores en consola; también con más de 500 movimientos y con una cuenta vacía.

- [ ] **Step 4: Actualizar la documentación**

En `docs/Claude Context.md`: gotcha 17 (logo SVG y una sola familia), sección de colores, mapa de archivos, `store/monthSelectors.ts`, rutas y la regla de calcular «Puedes gastar» solo con ambos stores en `ready`. En `docs/TODO.md`, el resultado del punto 7 en su parte de diseño.

- [ ] **Step 5: Verificación final y commit**

Comprobación completa y `git diff --check`. Commit: `frontend: remove legacy styles and document redesign`. No fusionar: mostrar el resultado al usuario.
