// El bloqueo por onKeyDown no es suficiente: Firefox permite escribir letras
// en un <input type="number"> igual (solo lo marca inválido al enviar), y
// ninguno de los dos navegadores filtra el pegado. Por eso se sanea el valor
// en cada cambio en vez de intentar bloquear teclas.

/** Deja solo dígitos, comas y puntos; todo lo demás (letras, +, -, e) se descarta. Si están bien puestos lo decide parseAmountInput. */
export function sanitizeAmountInput(raw: string): string {
  return raw.replace(/[^0-9.,]/g, "");
}

/**
 * Convierte el texto a número. La coma solo separa miles y el punto, centavos
 * («1,500.50»). Cualquier otra forma («12,50», «1.500,50») es ambigua y da NaN,
 * para no guardar un monto equivocado.
 */
export function parseAmountInput(value: string): number {
  if (!/^(\d*|\d{1,3}(,\d{3})+)(\.\d*)?$/.test(value)) return NaN;
  return parseFloat(value.replace(/,/g, ""));
}

/** Mensaje para un monto que parseAmountInput no acepta o que no es mayor a 0. */
export function amountErrorMessage(value: string): string {
  return /[.,]/.test(value) && Number.isNaN(parseAmountInput(value))
    ? "Usa la coma solo para miles y el punto para centavos, por ejemplo 1,500.50."
    : "El monto debe ser un número mayor a 0.";
}
