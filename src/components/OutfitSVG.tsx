// What Kya wears, in the 2D mascot (Mascot.tsx). Coordinates of its viewBox (-40 -50 80 96): the
// body/head is the rounded rect x -24…24, y -30…22, the white visor x -19…19, y -17…12, the eyes
// at (±8, -6), the antenna up to y -44.
import type { OutfitId } from "@/lib/kyaLook";

const RED = "#E63946";
const GOLD = "#F2C230";
const INK = "#1F2937";

/** Drawn before the body (behind it). */
export function OutfitBehindSVG({ outfit }: { outfit: OutfitId }) {
  if (outfit !== "cape") return null;
  return (
    <g>
      <path d="M -21 -6 Q -36 22 -28 41 L 28 41 Q 36 22 21 -6 Z" fill={RED} />
      <path d="M -28 41 L 28 41" stroke="#B42532" strokeWidth={2} />
    </g>
  );
}

/** Drawn over the body. */
export function OutfitSVG({ outfit }: { outfit: OutfitId }) {
  switch (outfit) {
    case "casquette":
      return (
        <g>
          <path d="M -23 -25 Q -22 -45 0 -45 Q 22 -45 23 -25 Z" fill={RED} />
          <path d="M 4 -26 Q 22 -29 33 -23 Q 22 -21 4 -23 Z" fill="#B42532" />
          <circle cx={0} cy={-45} r={2.4} fill="#FFFFFF" />
        </g>
      );
    case "lunettes":
      return (
        <g fill="rgba(255,255,255,0.18)" stroke={INK} strokeWidth={2}>
          <circle cx={-8} cy={-6} r={6.8} />
          <circle cx={8} cy={-6} r={6.8} />
          <path d="M -1.2 -7 Q 0 -9 1.2 -7" fill="none" />
          <path d="M -14.8 -7 L -21 -9 M 14.8 -7 L 21 -9" fill="none" />
        </g>
      );
    case "noeud":
      return (
        <g fill={RED}>
          <path d="M 0 16 L -9 10.5 L -9 21.5 Z" />
          <path d="M 0 16 L 9 10.5 L 9 21.5 Z" />
          <circle cx={0} cy={16} r={2.6} />
        </g>
      );
    case "casque":
      return (
        <g>
          <path d="M -25 -10 Q -27 -42 0 -42 Q 27 -42 25 -10" fill="none" stroke={INK} strokeWidth={3.2} />
          <rect x={-31} y={-17} width={9} height={15} rx={4} fill={INK} />
          <rect x={22} y={-17} width={9} height={15} rx={4} fill={INK} />
          <rect x={-29} y={-14} width={3} height={9} rx={1.5} fill={RED} />
          <rect x={26} y={-14} width={3} height={9} rx={1.5} fill={RED} />
        </g>
      );
    case "foulard":
      return (
        <g>
          <defs>
            <pattern id="kya-wax" width={8} height={8} patternUnits="userSpaceOnUse">
              <rect width={8} height={8} fill="#E8772E" />
              <circle cx={4} cy={4} r={2.8} fill="#1B7F4B" />
              <circle cx={4} cy={4} r={1.4} fill="#F7D046" />
            </pattern>
          </defs>
          <path d="M -24 -21 Q -24 -44 0 -44 Q 24 -44 24 -21 Q 0 -28 -24 -21 Z" fill="url(#kya-wax)" />
          <ellipse cx={6} cy={-46} rx={7} ry={4} transform="rotate(-25 6 -46)" fill="url(#kya-wax)" />
          <ellipse cx={-5} cy={-46} rx={6} ry={3.5} transform="rotate(30 -5 -46)" fill="url(#kya-wax)" />
        </g>
      );
    case "couronne":
      return (
        <g>
          <path d="M -14 -29 L -15 -42 L -7.5 -35 L 0 -45 L 7.5 -35 L 15 -42 L 14 -29 Z" fill={GOLD} stroke="#C99A0E" strokeWidth={1} />
          <circle cx={0} cy={-33} r={2} fill={RED} />
        </g>
      );
    case "toque":
      return (
        <g>
          <rect x={-13} y={-36} width={26} height={8} rx={2} fill={INK} />
          <path d="M -24 -37 L 0 -45 L 24 -37 L 0 -30 Z" fill={INK} />
          <path d="M 0 -38 L 18 -36 L 18 -27" stroke={GOLD} strokeWidth={1.6} fill="none" />
          <circle cx={18} cy={-26} r={2} fill={GOLD} />
        </g>
      );
    default:
      return null;
  }
}
