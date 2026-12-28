/** Mensaje para una fecha obligatoria sin valor. */
export const dateError = (unreadable: boolean) =>
  unreadable ? "Escribe la fecha como dd/mm/aaaa." : "Selecciona una fecha.";
