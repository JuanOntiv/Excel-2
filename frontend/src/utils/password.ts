// Política de fortaleza de contraseña, espejo de la validación del backend
// (app/utils/password.py). El backend es la fuente de verdad; esto es solo UX
// para dar feedback inmediato antes de enviar el formulario.

export const MIN_PASSWORD_LENGTH = 10;

export const PASSWORD_REQUIREMENTS =
  `Mínimo ${MIN_PASSWORD_LENGTH} caracteres, con al menos una mayúscula, un número y un símbolo.`;

export interface PasswordCheck {
  label: string;
  met: boolean;
}

/** Lista de requisitos individuales, para mostrar como checklist en vivo. */
export function getPasswordChecks(password: string): PasswordCheck[] {
  return [
    { label: `Al menos ${MIN_PASSWORD_LENGTH} caracteres`, met: password.length >= MIN_PASSWORD_LENGTH },
    { label: "Una mayúscula", met: /[A-Z]/.test(password) },
    { label: "Un número", met: /[0-9]/.test(password) },
    { label: "Un símbolo", met: /[^A-Za-z0-9]/.test(password) },
  ];
}

/**
 * Devuelve un mensaje de error si la contraseña no cumple la política, o null
 * si es válida.
 *
 * Solo cubre las reglas de composición. El backend valida además que la
 * contraseña no esté en una lista de las más comunes y que no contenga el
 * nombre ni el correo del usuario; esas dos llegan como 400 con el detalle
 * puesto, así que los formularios muestran `response.data.detail` en vez de un
 * mensaje propio.
 */
export function validatePasswordStrength(password: string): string | null {
  const problems = getPasswordChecks(password)
    .filter((c) => !c.met)
    .map((c) => c.label.charAt(0).toLowerCase() + c.label.slice(1));

  if (problems.length === 0) return null;
  return "La contraseña debe tener " + problems.join(", ") + ".";
}
