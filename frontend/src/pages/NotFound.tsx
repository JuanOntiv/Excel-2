import { Link } from "react-router-dom";
import { Card } from "../components/ui/Card";

// Página 404 para rutas no encontradas. Se renderiza dentro del AppShell
// (con la navegación), así el usuario autenticado no queda "perdido".
export default function NotFound() {
  return (
    <Card className="mx-auto flex max-w-md flex-col items-center gap-3 py-12 text-center">
      <h1 className="text-2xl font-extrabold">Aquí no hay nada</h1>
      <p className="text-sm text-muted">La página que buscas no existe o cambió de lugar.</p>
      <Link
        to="/dashboard"
        className="mt-2 inline-flex min-h-11 items-center rounded-control bg-hero px-5 font-semibold text-white hover:opacity-90 dark:bg-lime dark:text-on-accent"
      >
        Ir a Inicio
      </Link>
    </Card>
  );
}
