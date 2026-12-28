import { useState } from "react";

/** Corta una lista en páginas. Si la última se queda vacía se retrocede una. */
export function usePages<T>(items: T[], pageSize: number) {
  const [requested, setPage] = useState(0);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requested, totalPages - 1);
  return { visible: items.slice(page * pageSize, (page + 1) * pageSize), page, totalPages, setPage };
}
