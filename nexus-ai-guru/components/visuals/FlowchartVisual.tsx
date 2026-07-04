"use client";
/**
 * Renders a flowchart from Mermaid syntax. This is deliberately the one
 * case where the AI writes near-final rendering syntax directly, rather
 * than pure numeric parameters — because Mermaid syntax is plain text
 * ("A[Start] --> B{n even?}"), which is a language task, not a spatial
 * one. Small models are meaningfully more reliable at this than at
 * emitting raw SVG coordinates. Mermaid itself still computes all layout
 * (node positions, arrow routing) deterministically.
 */
import { useEffect, useRef, useState } from "react";
import type { FlowchartVisual as FlowchartVisualType } from "@/lib/visual-schema";

let mermaidInitialized = false;

export function FlowchartVisual({ visual }: { visual: FlowchartVisualType }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [svg, setSvg] = useState("");

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        if (!mermaidInitialized) {
          mermaid.initialize({
            startOnLoad: false,
            theme: "base",
            themeVariables: {
              primaryColor: "#284134",
              primaryTextColor: "#f4f1e8",
              primaryBorderColor: "#e8a33d",
              lineColor: "#b9c4ba",
              background: "#1f3328",
              fontFamily: "Work Sans, sans-serif",
              fontSize: "13px",
            },
          });
          mermaidInitialized = true;
        }
        const id = `mermaid-${Math.random().toString(36).slice(2, 9)}`;
        const { svg: rendered } = await mermaid.render(id, visual.mermaidSyntax.trim());
        if (!cancelled) setSvg(rendered);
      } catch {
        if (!cancelled) setError("Couldn't render this diagram.");
      }
    })();

    return () => { cancelled = true; };
  }, [visual.mermaidSyntax]);

  if (error) {
    return <div className="rounded-lg border border-board3 bg-board p-4 text-xs text-terracotta text-center">{error}</div>;
  }

  return (
    <div
      ref={containerRef}
      className="mermaid-visual rounded-lg border border-board3 bg-board p-4 flex justify-center overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
