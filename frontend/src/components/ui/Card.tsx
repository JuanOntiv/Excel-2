import type { ReactNode } from "react";

type Tone = "plain" | "hero" | "lime" | "wine" | "gold";

const TONES: Record<Tone, string> = {
  plain: "bg-card text-ink",
  hero: "bg-hero text-white",
  lime: "bg-lime text-on-accent",
  wine: "bg-wine text-white",
  gold: "bg-gold text-on-accent",
};

interface CardProps {
  tone?: Tone;
  as?: "section" | "article" | "div";
  className?: string;
  children: ReactNode;
}

export function Card({ tone = "plain", as: Tag = "section", className = "", children }: CardProps) {
  return (
    <Tag className={`min-w-0 wrap-anywhere rounded-card p-5 md:p-6 ${TONES[tone]} ${className}`}>
      {children}
    </Tag>
  );
}
