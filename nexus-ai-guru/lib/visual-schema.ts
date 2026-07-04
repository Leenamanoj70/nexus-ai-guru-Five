/**
 * Visual schema — the structured "what to draw" data the AI outputs.
 * The AI NEVER produces raw pixel/vertex coordinates — only these small,
 * checkable parameters. A deterministic renderer (components/visuals/)
 * turns each type into a correct diagram. This is the core design
 * decision behind the whole visual layer: small on-device models are
 * unreliable at spatial reasoning, but reliable at picking a type and
 * filling in a few numbers.
 *
 * Scoped to Maths today (Nexus Ai-Guru's actual subject). The dispatcher
 * pattern in components/visuals/DiagramRenderer.tsx is intentionally
 * generic — adding "biology-diagram" or "map" later means adding a case
 * to the switch and a renderer component, not redesigning this contract.
 */

export type VisualType =
  | "graph"        // y = f(x) plot — Chart.js
  | "bar-chart"     // categorical data — Chart.js
  | "geometry"      // triangle / circle / rectangle / polygon — Canvas
  | "fraction"      // fraction bar or pie — Canvas
  | "number-line"   // number line with marked points — Canvas
  | "flowchart"     // steps/algorithm — Mermaid
  | "solid-3d";     // cone / cylinder / sphere / cube — Three.js (mensuration)

export interface GraphVisual {
  type: "graph";
  expression: string;        // e.g. "x^2 - 4" — evaluated by mathjs, never eval()'d as JS
  domain: [number, number];  // e.g. [-5, 5]
  label?: string;
}

export interface BarChartVisual {
  type: "bar-chart";
  labels: string[];
  values: number[];
  label?: string;
}

export interface GeometryVisual {
  type: "geometry";
  shape: "triangle" | "circle" | "rectangle" | "right-triangle";
  // Only the numbers needed to compute the shape — never coordinates.
  sides?: [number, number, number];   // triangle: three side lengths
  legs?: [number, number];             // right-triangle: the two legs
  radius?: number;                     // circle
  width?: number; height?: number;     // rectangle
  labels?: Record<string, string>;     // e.g. {"a": "3 cm", "b": "4 cm"}
}

export interface FractionVisual {
  type: "fraction";
  numerator: number;
  denominator: number;
  style?: "bar" | "pie";
}

export interface NumberLineVisual {
  type: "number-line";
  min: number; max: number;
  points: { value: number; label?: string }[];
}

export interface FlowchartVisual {
  type: "flowchart";
  // Plain Mermaid flowchart syntax, e.g. "A[Start] --> B{n even?}"
  // The AI writes this directly — Mermaid syntax is forgiving text, not
  // coordinates, which is exactly the kind of task small models handle well.
  mermaidSyntax: string;
}

export interface Solid3DVisual {
  type: "solid-3d";
  shape: "cone" | "cylinder" | "sphere" | "cube";
  radius?: number;
  height?: number;
  side?: number;
  labels?: Record<string, string>;
}

export type Visual =
  | GraphVisual | BarChartVisual | GeometryVisual
  | FractionVisual | NumberLineVisual | FlowchartVisual | Solid3DVisual;

/** Loose runtime check — used before rendering, so a malformed AI output
 *  (especially from the weaker offline model) degrades to "no diagram"
 *  instead of crashing the lesson. */
export function isValidVisual(v: any): v is Visual {
  if (!v || typeof v !== "object" || typeof v.type !== "string") return false;
  switch (v.type as VisualType) {
    case "graph":       return typeof v.expression === "string" && Array.isArray(v.domain) && v.domain.length === 2;
    case "bar-chart":   return Array.isArray(v.labels) && Array.isArray(v.values) && v.labels.length === v.values.length;
    case "geometry":    return typeof v.shape === "string";
    case "fraction":    return typeof v.numerator === "number" && typeof v.denominator === "number" && v.denominator !== 0;
    case "number-line": return typeof v.min === "number" && typeof v.max === "number" && Array.isArray(v.points);
    case "flowchart":   return typeof v.mermaidSyntax === "string" && v.mermaidSyntax.trim().length > 0;
    case "solid-3d":    return typeof v.shape === "string";
    default:            return false;
  }
}
