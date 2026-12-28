import { BigFigure } from "../home/BigFigure";
import { Card } from "../ui/Card";

export function Figure({ title, value, caption, wide }: { title: string; value: string; caption?: string; wide?: boolean }) {
  return (
    <Card className={wide ? "col-span-2 md:col-span-1" : ""}>
      <h2 className="text-lg font-bold">{title}</h2>
      <div className="mt-2 mb-1.5">
        <BigFigure text={value} max="clamp(1.8125rem,3.4vw,2.75rem)" />
      </div>
      {caption && <p className="text-sm text-muted">{caption}</p>}
    </Card>
  );
}
