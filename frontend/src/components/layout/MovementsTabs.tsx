import { useLocation, useNavigate } from "react-router-dom";
import { Segmented } from "../ui/Segmented";

const TABS = [
  { value: "/movements", label: "Movimientos" },
  { value: "/recurring", label: "Recurrentes" },
  { value: "/categories", label: "Categorías" },
];

export function MovementsTabs() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <div className="md:hidden">
      <Segmented surface label="Secciones de movimientos" value={pathname} options={TABS} onChange={(to) => navigate(to)} />
    </div>
  );
}
