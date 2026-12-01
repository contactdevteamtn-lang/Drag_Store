/**
 * Login-screen illustration: inside a neighbourhood droguerie — shelves of cleaning products,
 * paint and rolls, and the counter with a barcode scanner. Pure SVG using the theme colours, so it
 * follows the palette the user picked and needs no image download.
 */
type P = { x: number; b: number; c: string };

function Spray({ x, b, c }: P) {
  return (
    <g>
      <rect x={x} y={b - 72} width={38} height={72} rx={9} className={c} />
      <rect
        x={x + 7}
        y={b - 52}
        width={24}
        height={24}
        rx={4}
        className="fill-card"
        opacity={0.9}
      />
      <rect x={x + 11} y={b - 84} width={16} height={13} className="fill-card" />
      <rect x={x + 3} y={b - 99} width={32} height={16} rx={5} className="fill-card" />
      <rect x={x + 33} y={b - 96} width={12} height={7} rx={2} className="fill-card" />
      <rect
        x={x + 8}
        y={b - 84}
        width={6}
        height={14}
        rx={3}
        className="fill-card"
        transform={`rotate(-18 ${x + 11} ${b - 84})`}
      />
    </g>
  );
}

function Jug({ x, b, c }: P) {
  return (
    <g>
      <path
        d={`M${x + 34} ${b - 112}h14a8 8 0 0 1 8 8v22h-10v-20h-12z`}
        className={c}
        opacity={0.85}
      />
      <rect x={x} y={b - 96} width={58} height={96} rx={13} className={c} />
      <rect x={x + 8} y={b - 110} width={18} height={16} rx={4} className="fill-card" />
      <rect
        x={x + 9}
        y={b - 66}
        width={40}
        height={34}
        rx={5}
        className="fill-card"
        opacity={0.9}
      />
      <rect x={x + 15} y={b - 56} width={28} height={5} rx={2.5} className={c} />
      <rect x={x + 15} y={b - 46} width={18} height={4} rx={2} className={c} opacity={0.6} />
    </g>
  );
}

function PaintCan({ x, b, c }: P) {
  return (
    <g>
      <path
        d={`M${x + 6} ${b - 64}q24 -30 48 0`}
        fill="none"
        strokeWidth={3}
        className="stroke-sidebar/60"
      />
      <rect x={x} y={b - 64} width={60} height={64} rx={5} className={c} />
      <rect x={x} y={b - 48} width={60} height={28} className="fill-card" opacity={0.92} />
      <circle cx={x + 18} cy={b - 34} r={7} className={c} />
      <rect x={x + 30} y={b - 38} width={22} height={4} rx={2} className="fill-sidebar/40" />
      <rect x={x + 30} y={b - 30} width={14} height={4} rx={2} className="fill-sidebar/30" />
      <ellipse cx={x + 30} cy={b - 64} rx={30} ry={5} className="fill-sidebar/25" />
    </g>
  );
}

function Rolls({ x, b }: { x: number; b: number }) {
  const roll = (rx: number, ry: number, k: string) => (
    <g key={k}>
      <rect
        x={rx}
        y={ry}
        width={30}
        height={38}
        rx={7}
        className="fill-card stroke-border"
        strokeWidth={2}
      />
      <ellipse cx={rx + 15} cy={ry + 6} rx={5} ry={3} className="fill-muted" />
    </g>
  );
  return (
    <g>
      {roll(x, b - 38, "a")}
      {roll(x + 32, b - 38, "b")}
      {roll(x + 64, b - 38, "c")}
      {roll(x + 16, b - 77, "d")}
      {roll(x + 48, b - 77, "e")}
    </g>
  );
}

function Bucket({ x, b, c }: P) {
  return (
    <g>
      <path
        d={`M${x + 8} ${b - 60}q34 -42 68 0`}
        fill="none"
        strokeWidth={3}
        className="stroke-sidebar/50"
      />
      <path d={`M${x} ${b - 62}h84l-9 62h-66z`} className={c} />
      <rect x={x - 3} y={b - 66} width={90} height={9} rx={4} className={c} />
      <rect
        x={x - 3}
        y={b - 66}
        width={90}
        height={9}
        rx={4}
        className="fill-card"
        opacity={0.25}
      />
    </g>
  );
}

function Sponges({ x, b }: { x: number; b: number }) {
  return (
    <g>
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={x + i * 34} y={b - 24} width={30} height={24} rx={4} className="fill-accent" />
          <rect x={x + i * 34} y={b - 30} width={30} height={8} rx={3} className="fill-success" />
        </g>
      ))}
    </g>
  );
}

export function StoreIllustration({ className }: { className?: string }) {
  const bars = [0, 3, 5, 9, 11, 14, 18, 20, 23, 27, 30, 32, 36, 39, 43, 45, 49, 52, 56, 58];
  return (
    <svg
      viewBox="0 0 600 820"
      preserveAspectRatio="xMidYMid slice"
      className={className}
      aria-hidden
    >
      {/* back wall with tiles */}
      <rect width="600" height="820" className="fill-primary-soft" />
      {[...Array(9).keys()].map((i) => (
        <rect key={i} x={0} y={i * 80} width={600} height={1.5} className="fill-sidebar/5" />
      ))}

      {/* hanging sign */}
      <rect x="196" y="0" width="4" height="34" className="fill-sidebar/40" />
      <rect x="400" y="0" width="4" height="34" className="fill-sidebar/40" />
      <rect x="130" y="30" width="340" height="62" rx="14" className="fill-sidebar" />
      <text
        x="300"
        y="72"
        textAnchor="middle"
        fontSize="30"
        fontWeight="800"
        letterSpacing="7"
        fontFamily="Bricolage Grotesque, sans-serif"
        className="fill-accent"
      >
        DROGUERIE
      </text>

      {/* shelving unit */}
      <rect x="28" y="118" width="544" height="470" rx="8" className="fill-card" />
      <rect x="28" y="118" width="14" height="470" className="fill-sidebar/70" />
      <rect x="558" y="118" width="14" height="470" className="fill-sidebar/70" />
      <rect x="28" y="112" width="544" height="14" rx="4" className="fill-sidebar" />
      {[268, 418, 568].map((y) => (
        <g key={y}>
          <rect x="42" y={y} width="516" height="12" className="fill-sidebar/80" />
          <rect x="42" y={y + 12} width="516" height="6" className="fill-sidebar/20" />
        </g>
      ))}

      {/* top shelf: sprays and detergent jugs */}
      <Spray x={58} b={268} c="fill-primary" />
      <Spray x={104} b={268} c="fill-success" />
      <Jug x={152} b={268} c="fill-destructive" />
      <Jug x={218} b={268} c="fill-chart-5" />
      <Spray x={284} b={268} c="fill-warning" />
      <Spray x={330} b={268} c="fill-primary" />
      <Jug x={380} b={268} c="fill-success" />
      <Jug x={446} b={268} c="fill-primary" />
      <Spray x={510} b={268} c="fill-destructive" />

      {/* middle shelf: paint, rolls, bucket */}
      <PaintCan x={58} b={418} c="fill-primary" />
      <PaintCan x={126} b={418} c="fill-warning" />
      <PaintCan x={194} b={418} c="fill-success" />
      <Rolls x={268} b={418} />
      <Bucket x={384} b={418} c="fill-destructive" />
      <Spray x={486} b={418} c="fill-chart-5" />

      {/* bottom shelf: sponges and refills */}
      <Sponges x={58} b={568} />
      <Jug x={170} b={568} c="fill-warning" />
      <Jug x={236} b={568} c="fill-primary" />
      <Jug x={302} b={568} c="fill-success" />
      <PaintCan x={372} b={568} c="fill-destructive" />
      <PaintCan x={440} b={568} c="fill-primary" />
      <Spray x={510} b={568} c="fill-accent" />

      {/* counter */}
      <rect x="0" y="628" width="600" height="192" className="fill-sidebar" />
      <rect x="0" y="616" width="600" height="18" rx="3" className="fill-accent" />
      {[...Array(6).keys()].map((i) => (
        <rect key={i} x={20 + i * 100} y={660} width={80} height={140} rx={8} className="fill-sidebar-accent" opacity={0.5} />
      ))}

      {/* till screen */}
      <rect x="96" y="566" width="16" height="52" className="fill-muted" />
      <rect x="70" y="608" width="70" height="10" rx="3" className="fill-muted" />
      <rect x="44" y="474" width="122" height="96" rx="10" className="fill-sidebar" />
      <rect x="52" y="482" width="106" height="74" rx="5" className="fill-primary" />
      <rect x="62" y="494" width="60" height="7" rx="3.5" className="fill-card" opacity={0.85} />
      <rect x="62" y="508" width="84" height="5" rx="2.5" className="fill-card" opacity={0.5} />
      <rect x="62" y="518" width="70" height="5" rx="2.5" className="fill-card" opacity={0.5} />
      <rect x="62" y="534" width="48" height="12" rx="4" className="fill-accent" />

      {/* product box with barcode, and the scanner reading it */}
      <rect x="360" y="548" width="140" height="70" rx="6" className="fill-card stroke-border" strokeWidth={2} />
      <rect x="378" y="560" width="76" height="40" rx="3" className="fill-card" />
      {bars.map((bx, i) => (
        <rect key={bx} x={380 + bx * 1.2} y={562} width={i % 3 ? 1.6 : 3} height={34} className="fill-sidebar" />
      ))}
      <rect x="462" y="562" width="28" height="10" rx="3" className="fill-primary" />
      <path d="M318 520 L380 574 L454 574 L330 512 z" className="fill-destructive" opacity={0.22} />
      <rect x="374" y="574" width="84" height="3" rx="1.5" className="fill-destructive" />
      <g transform="rotate(28 300 510)">
        <rect x="262" y="492" width="80" height="34" rx="12" className="fill-sidebar-accent" />
        <rect x="330" y="498" width="14" height="22" rx="4" className="fill-destructive" opacity={0.85} />
        <path d="M272 520h28l-8 62h-22z" className="fill-sidebar-accent" />
        <rect x="290" y="524" width="8" height="18" rx="3" className="fill-accent" />
      </g>
    </svg>
  );
}
