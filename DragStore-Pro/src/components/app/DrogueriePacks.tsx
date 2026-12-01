/**
 * Droguerie products drawn in SVG with the theme tokens, so they follow the palette the user
 * picked (and light / dark mode). Used by the login showcase.
 */
export type PackKind =
  | "javel"
  | "vaisselle"
  | "lessive"
  | "vitres"
  | "peinture"
  | "eponges"
  | "seau"
  | "balai";

export const PACKS: PackKind[] = [
  "javel",
  "vaisselle",
  "lessive",
  "vitres",
  "peinture",
  "eponges",
  "seau",
  "balai",
];

const Shadow = () => <ellipse cx="60" cy="110" rx="34" ry="5" className="fill-foreground/10" />;

function Javel() {
  return (
    <>
      <Shadow />
      <path d="M66 30v-8h16a8 8 0 0 1 8 8v14h-9V31z" className="fill-card stroke-border" strokeWidth="2" />
      <rect x="28" y="32" width="64" height="76" rx="11" className="fill-card stroke-border" strokeWidth="2" />
      <rect x="34" y="22" width="18" height="13" rx="3" className="fill-destructive" />
      <rect x="36" y="56" width="48" height="36" rx="5" className="fill-primary" />
      <text x="60" y="78" textAnchor="middle" fontSize="12" fontWeight="800" className="fill-primary-foreground">
        JAVEL
      </text>
      <rect x="33" y="38" width="5" height="62" rx="2.5" className="fill-foreground/5" />
    </>
  );
}

function Vaisselle() {
  return (
    <>
      <Shadow />
      <rect x="51" y="10" width="18" height="9" rx="3" className="fill-card stroke-border" strokeWidth="2" />
      <path d="M53 19h14l6 14H47z" className="fill-success" />
      <rect x="40" y="30" width="40" height="78" rx="14" className="fill-success" />
      <rect x="45" y="56" width="30" height="34" rx="5" className="fill-card" />
      <circle cx="60" cy="68" r="6" className="fill-accent" />
      <rect x="50" y="80" width="20" height="4" rx="2" className="fill-success/60" />
      <rect x="44" y="36" width="5" height="62" rx="2.5" className="fill-card/40" />
    </>
  );
}

function Lessive() {
  return (
    <>
      <Shadow />
      <rect x="26" y="26" width="68" height="82" rx="6" className="fill-accent" />
      <rect x="26" y="26" width="68" height="14" rx="6" className="fill-accent-foreground/15" />
      <rect x="44" y="20" width="32" height="10" rx="4" className="fill-card stroke-border" strokeWidth="2" />
      <rect x="26" y="54" width="68" height="30" className="fill-card" />
      <text x="60" y="74" textAnchor="middle" fontSize="11" fontWeight="800" className="fill-primary">
        LESSIVE
      </text>
      <circle cx="40" cy="96" r="5" className="fill-card/70" />
      <circle cx="52" cy="98" r="3.5" className="fill-card/60" />
      <circle cx="80" cy="96" r="4" className="fill-card/60" />
    </>
  );
}

function Vitres() {
  return (
    <>
      <Shadow />
      <path d="M44 16h30l16 6v7H76l-6 6H48z" className="fill-card stroke-border" strokeWidth="2" />
      <rect x="52" y="34" width="14" height="10" className="fill-card stroke-border" strokeWidth="2" />
      <path d="M50 44h18l8 14v42a8 8 0 0 1-8 8H50a8 8 0 0 1-8-8V58z" className="fill-chart-5" />
      <rect x="46" y="66" width="26" height="28" rx="4" className="fill-card" />
      <path d="M52 86l14-14M56 90l10-10" className="stroke-chart-5" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="98" cy="22" r="2.5" className="fill-chart-5/60" />
      <circle cx="104" cy="30" r="2" className="fill-chart-5/40" />
      <circle cx="100" cy="14" r="1.8" className="fill-chart-5/40" />
    </>
  );
}

function Peinture() {
  return (
    <>
      <Shadow />
      <path d="M30 46q30-34 60 0" fill="none" strokeWidth="3" className="stroke-muted-foreground" />
      <rect x="26" y="44" width="68" height="64" rx="5" className="fill-muted stroke-border" strokeWidth="2" />
      <ellipse cx="60" cy="44" rx="34" ry="6" className="fill-accent" />
      <path d="M40 44v16a4 4 0 0 0 8 0V44zM70 44v10a4 4 0 0 0 8 0V44z" className="fill-accent" />
      <rect x="26" y="66" width="68" height="28" className="fill-primary" />
      <circle cx="42" cy="80" r="7" className="fill-accent" />
      <rect x="54" y="75" width="30" height="4" rx="2" className="fill-primary-foreground/80" />
      <rect x="54" y="83" width="20" height="3" rx="1.5" className="fill-primary-foreground/50" />
    </>
  );
}

function Eponges() {
  return (
    <>
      <Shadow />
      <g transform="rotate(-8 60 90)">
        <rect x="24" y="80" width="64" height="24" rx="5" className="fill-warning" />
        <rect x="24" y="72" width="64" height="10" rx="4" className="fill-success" />
      </g>
      <g transform="rotate(6 60 60)">
        <rect x="34" y="50" width="62" height="24" rx="5" className="fill-warning" />
        <rect x="34" y="42" width="62" height="10" rx="4" className="fill-success" />
        <circle cx="48" cy="62" r="2" className="fill-warning-foreground/25" />
        <circle cx="62" cy="66" r="2" className="fill-warning-foreground/25" />
        <circle cx="78" cy="60" r="2" className="fill-warning-foreground/25" />
      </g>
      <circle cx="28" cy="40" r="6" className="fill-card stroke-border" strokeWidth="1.5" />
      <circle cx="20" cy="54" r="3.5" className="fill-card stroke-border" strokeWidth="1.5" />
    </>
  );
}

function Seau() {
  return (
    <>
      <Shadow />
      <rect x="70" y="6" width="6" height="74" rx="3" className="fill-accent" transform="rotate(14 73 80)" />
      <path d="M58 66q8-10 22-6l4 14H58z" className="fill-muted-foreground/60" />
      <path d="M26 56q34-40 68 0" fill="none" strokeWidth="3" className="stroke-muted-foreground" />
      <path d="M24 58h72l-8 50H32z" className="fill-primary" />
      <rect x="20" y="52" width="80" height="10" rx="4" className="fill-primary" />
      <rect x="20" y="52" width="80" height="10" rx="4" className="fill-primary-foreground/25" />
      <rect x="30" y="78" width="60" height="5" rx="2.5" className="fill-primary-foreground/20" />
    </>
  );
}

function Balai() {
  return (
    <>
      <Shadow />
      <rect x="56" y="4" width="8" height="74" rx="4" className="fill-accent" />
      <rect x="54" y="2" width="12" height="8" rx="3" className="fill-destructive" />
      <path d="M44 76h32l4 8H40z" className="fill-destructive" />
      <path d="M40 84h40l12 24H28z" className="fill-warning" />
      {[36, 44, 52, 60, 68, 76, 84].map((x) => (
        <path key={x} d={`M${60 + (x - 60) * 0.55} 86L${x} 107`} className="stroke-warning-foreground/30" strokeWidth="1.5" />
      ))}
    </>
  );
}

const ART: Record<PackKind, () => React.JSX.Element> = {
  javel: Javel,
  vaisselle: Vaisselle,
  lessive: Lessive,
  vitres: Vitres,
  peinture: Peinture,
  eponges: Eponges,
  seau: Seau,
  balai: Balai,
};

export function DrogueriePack({ kind, className }: { kind: PackKind; className?: string }) {
  const Art = ART[kind];
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <Art />
    </svg>
  );
}
