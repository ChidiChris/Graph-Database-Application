import { useMemo } from "react";
import { Link } from "@tanstack/react-router";

import type { GraphView } from "@/lib/graph/engine";

const COLORS: Record<string, string> = {
  Company: "var(--company)",
  Person: "var(--person)",
  Jurisdiction: "var(--jurisdiction)",
  Sector: "var(--sector)",
};

interface Props {
  view: GraphView;
  rootId: string;
}

const WIDTH = 760;
const HEIGHT = 520;

export function GraphCanvas({ view, rootId }: Props) {
  const positions = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    const byDepth = new Map<number, typeof view.nodes>();
    for (const n of view.nodes) {
      const bucket = byDepth.get(n.depth) ?? [];
      bucket.push(n);
      byDepth.set(n.depth, bucket);
    }
    const cx = WIDTH / 2;
    const cy = HEIGHT / 2;
    map.set(rootId, { x: cx, y: cy });

    for (const [depth, group] of byDepth) {
      if (depth === 0) continue;
      const radius = depth * 150;
      const step = (Math.PI * 2) / group.length;
      group.forEach((n, i) => {
        const angle = i * step - Math.PI / 2 + depth * 0.35;
        map.set(n.id, {
          x: cx + Math.cos(angle) * radius,
          y: cy + Math.sin(angle) * radius * 0.62,
        });
      });
    }
    return map;
  }, [view, rootId]);

  if (view.nodes.length <= 1) {
    return (
      <div className="flex h-[320px] items-center justify-center rounded-lg border border-dashed border-border">
        <p className="text-sm text-muted-foreground">No connections recorded for this entity.</p>
      </div>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-auto w-full"
      role="img"
      aria-label="Ownership network diagram"
    >
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--border)" />
        </marker>
      </defs>

      {view.edges.map((e, i) => {
        const a = positions.get(e.from);
        const b = positions.get(e.to);
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        return (
          <g key={i}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={e.type === "OWNS" ? "var(--company)" : "var(--border)"}
              strokeOpacity={e.type === "OWNS" ? 0.55 : 0.5}
              strokeWidth={e.type === "OWNS" ? 1.6 : 1}
              strokeDasharray={e.type === "SHARES_ADDRESS_WITH" ? "4 4" : undefined}
              markerEnd="url(#arrow)"
            />
            {e.percent ? (
              <text
                x={mx}
                y={my - 4}
                textAnchor="middle"
                className="font-mono"
                fontSize="9"
                fill="var(--muted-foreground)"
              >
                {e.percent}%
              </text>
            ) : null}
          </g>
        );
      })}

      {view.nodes.map((n) => {
        const p = positions.get(n.id);
        if (!p) return null;
        const isRoot = n.id === rootId;
        const color = COLORS[n.label] ?? "var(--muted-foreground)";
        const r = isRoot ? 11 : n.label === "Company" ? 8 : 6;
        return (
          <Link key={n.id} to="/entity/$id" params={{ id: n.id }} className="cursor-pointer">
            <g>
              {isRoot ? (
                <circle cx={p.x} cy={p.y} r={20} fill={color} fillOpacity={0.12} />
              ) : null}
              <circle
                cx={p.x}
                cy={p.y}
                r={r}
                fill={color}
                fillOpacity={isRoot ? 1 : 0.85}
                stroke="var(--background)"
                strokeWidth={2}
              />
              <text
                x={p.x}
                y={isRoot ? p.y - r - 12 : p.y + r + 13}
                textAnchor="middle"
                fontSize="10.5"
                className="font-mono"
                fill={isRoot ? "var(--foreground)" : "var(--muted-foreground)"}
              >
                {n.name.length > 26 ? `${n.name.slice(0, 24)}…` : n.name}
              </text>
            </g>
          </Link>
        );
      })}
    </svg>
  );
}