import type { Layout } from "../../offerings";

interface Props {
  image?: string;
  alt: string;
  seats: number;
  layout: Layout;
  className?: string;
}

/** Shows the office photo, or a floor-plan illustration when none is set. */
export function OfficeImage({ image, alt, seats, layout, className = "" }: Props) {
  if (image) {
    return <img src={image} alt={alt} loading="lazy" className={`object-cover ${className}`} />;
  }
  return <FloorPlan alt={alt} seats={seats} layout={layout} className={className} />;
}

function FloorPlan({
  alt,
  seats,
  layout,
  className,
}: Omit<Props, "image"> & { className: string }) {
  const W = 400;
  const H = 240;
  const hall = layout === "open" || layout === "reserved";
  const walled = !hall;
  // Desk grid: up to 5 per row.
  const cols = Math.min(seats, seats > 6 ? 5 : 4);
  const rows = Math.ceil(seats / cols);
  const cellW = (W - 80) / cols;
  const cellH = (H - 90) / rows;
  const desks = Array.from({ length: hall ? 8 : seats }, (_, i) => {
    const c = hall ? i % 4 : i % cols;
    const r = hall ? Math.floor(i / 4) : Math.floor(i / cols);
    const cw = hall ? (W - 80) / 4 : cellW;
    const ch = hall ? (H - 90) / 2 : cellH;
    return {
      x: 40 + c * cw + cw / 2,
      y: 55 + r * ch + ch / 2,
      w: Math.min(cw - 14, 64),
      h: Math.min(ch - 22, 30),
      solid: hall ? layout === "reserved" && i === 5 : true,
    };
  });

  return (
    <svg
      role="img"
      aria-label={alt}
      viewBox={`0 0 ${W} ${H}`}
      className={`bg-mist ${className}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <rect
        x="20"
        y="20"
        width={W - 40}
        height={H - 40}
        rx="4"
        className="fill-ivory-card stroke-midnight"
        strokeWidth={walled ? 5 : 2}
        strokeDasharray={walled ? undefined : "6 5"}
      />
      {/* door */}
      <path d={`M${W - 90} ${H - 20} h44`} className="stroke-ivory-card" strokeWidth="7" />
      <path
        d={`M${W - 90} ${H - 20} q0 -40 44 -40`}
        fill="none"
        className="stroke-midnight"
        strokeWidth="1.5"
      />
      {/* window */}
      <path d="M120 20 h160" className="stroke-coral" strokeWidth="5" />
      {desks.map((d, i) => (
        <g key={i}>
          <rect
            x={d.x - d.w / 2}
            y={d.y - d.h / 2}
            width={d.w}
            height={d.h}
            rx="3"
            className={d.solid ? "fill-midnight" : "fill-mist stroke-midnight"}
            strokeWidth="1"
          />
          <circle
            cx={d.x}
            cy={d.y + d.h / 2 + 9}
            r="6"
            className={d.solid ? "fill-coral" : "fill-mist stroke-midnight"}
            strokeWidth="1"
          />
        </g>
      ))}
      <text
        x="30"
        y={H - 4}
        className="fill-midnight"
        fontSize="10"
        fontFamily="Inter, sans-serif"
        letterSpacing="1.5"
      >
        ILLUSTRATIVE FLOOR PLAN
      </text>
    </svg>
  );
}
