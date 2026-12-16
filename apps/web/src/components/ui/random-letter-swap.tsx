import { useMemo, useState } from "react";
import { motion, useReducedMotion, type Transition } from "framer-motion";
import { cn } from "@/lib/utils";

interface RandomLetterSwapProps {
  label: string;
  reverse?: boolean;
  transition?: Transition;
  staggerDuration?: number;
  staggerFrom?: "first" | "last" | "center" | "random";
  className?: string;
  onClick?: () => void;
}

// Segment into grapheme clusters so Devanagari vowel signs stay attached to consonants.
function segmentLabel(label: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter("mr", { granularity: "grapheme" });
    return Array.from(segmenter.segment(label), (s) => s.segment);
  }
  return Array.from(label);
}

export function RandomLetterSwap({
  label,
  reverse = false,
  transition = { duration: 0.6, type: "spring" },
  staggerDuration = 0.025,
  staggerFrom = "random",
  className,
  onClick,
}: RandomLetterSwapProps) {
  const [hovered, setHovered] = useState(false);
  const reduced = useReducedMotion();

  const glyphs = useMemo(() => segmentLabel(label), [label]);

  // Deterministic pseudo-random shuffle order per glyph count for smooth repeatable swaps.
  const order = useMemo(() => {
    const indices = glyphs.map((_, i) => i);
    if (staggerFrom === "first") return indices;
    if (staggerFrom === "last") return [...indices].reverse();
    if (staggerFrom === "center") {
      const mid = (indices.length - 1) / 2;
      return [...indices].sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
    }
    return [...indices].sort((a, b) => ((a * 7 + 3) % 11) - ((b * 7 + 3) % 11));
  }, [glyphs, staggerFrom]);

  const delayOf = (index: number) => order.indexOf(index) * staggerDuration;
  const swapY = reverse ? "100%" : "-100%";

  return (
    <span
      className={cn("inline-flex items-center overflow-hidden select-none leading-[1.35]", className)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <span className="sr-only">{label}</span>
      {glyphs.map((glyph, i) => {
        const display = glyph === " " ? "\u00A0" : glyph;
        const delay = delayOf(i);
        return (
          <span key={`${i}-${glyph}`} aria-hidden="true" className="relative inline-block overflow-hidden">
            <motion.span
              className="inline-block"
              animate={reduced ? undefined : { y: hovered ? swapY : "0%" }}
              transition={{ ...transition, delay }}
            >
              {display}
            </motion.span>
            <motion.span
              className="absolute left-0 inline-block"
              style={{ top: reverse ? "-100%" : "100%" }}
              animate={reduced ? undefined : { y: hovered ? swapY : "0%" }}
              transition={{ ...transition, delay }}
            >
              {display}
            </motion.span>
          </span>
        );
      })}
    </span>
  );
}
