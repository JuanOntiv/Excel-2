interface BigFigureProps {
  text: string;
  /** Tamaño cuando sobra espacio (cualquier longitud de CSS). */
  max: string;
  className?: string;
}

// Una cifra nunca se parte: se encoge según su largo y el ancho de la tarjeta.
// 0.6em es el ancho medio por carácter de la letra en negrita.
export function BigFigure({ text, max, className = "" }: BigFigureProps) {
  return (
    <div className="@container w-full min-w-0">
      <p
        className={`leading-none font-bold tracking-[-0.045em] whitespace-nowrap ${className}`}
        style={{ fontSize: `min(${max}, ${(100 / (text.length * 0.6)).toFixed(2)}cqi)` }}
      >
        {text}
      </p>
    </div>
  );
}
