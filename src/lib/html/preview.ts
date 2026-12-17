// La page de l'élève, prête pour l'aperçu (un iframe en bac à sable, voir components/html/Preview.tsx). Aucun script, aucun
// appel au réseau : seules les images de la boutique (dessinées ici) s'affichent, donc tout marche hors connexion.

const svg = (back: string, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200" viewBox="0 0 320 200"><rect width="320" height="200" fill="${back}"/>${body}</svg>`)}`;
const mangue = (x: number, y: number, r: number) =>
  `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-44 6C-46-30-8-46 22-36 52-26 52 12 28 30 2 48-42 44-44 6Z" fill="#F59E1B"/><path d="M-40 14C-30-20 4-34 34-28 12-6-10 16-34 30-38 26-40 20-40 14Z" fill="#E4572E" opacity=".55"/><path d="M18-36q8-14 22-14" stroke="#5D4037" stroke-width="5" fill="none"/><path d="M34-48q20-12 34 2-18 12-34-2Z" fill="#3E8E41"/></g>`;

export const IMAGES: Record<string, string> = {
  "mangue.png": svg("#FFF3D6", mangue(105, 118, -8) + mangue(205, 108, 14)),
  "ananas.png": svg(
    "#E3F4E1",
    '<path d="M160 74C128 50 118 28 124 12c14 8 22 18 27 32-1-16 2-28 9-38 7 10 10 22 9 38 5-14 13-24 27-32 6 16-4 38-36 62Z" fill="#2E7D32"/><ellipse cx="160" cy="126" rx="46" ry="60" fill="#E9A825"/><path d="M122 96l62 78M116 124l42 58M140 72l64 78M166 66l40 50M198 96l-62 78M204 124l-42 58M180 72l-64 78M154 66l-40 50" stroke="#A86A12" stroke-width="3"/>'
  ),
  "manioc.png": svg(
    "#F3E7DA",
    [62, 100, 138].map((y, i) => `<g transform="translate(${46 + i * 12} ${y - 10})"><rect width="196" height="28" rx="14" fill="${i % 2 ? "#5E7F3A" : "#6E9445"}"/><path d="M34 0v28M72 0v28M110 0v28M148 0v28" stroke="#E9DCC0" stroke-width="4"/></g>`).join("")
  ),
  "poisson.png": svg("#DDF0F7", '<path d="M62 104C98 56 176 52 224 98l44-30v66l-44-28C176 154 98 152 62 104Z" fill="#4D8FAC"/><path d="M130 76q26 28 0 56" stroke="#DDF0F7" stroke-width="5" fill="none"/><circle cx="98" cy="96" r="7" fill="#17323D"/>'),
  "pagne.png": svg(
    "#8E2A4A",
    [0, 1, 2].flatMap((r) => [0, 1, 2, 3, 4].map((c) => `<g transform="translate(${32 + c * 64} ${34 + r * 66})"><circle r="25" fill="${(r + c) % 2 ? "#F2B632" : "#1F7A6D"}"/><circle r="14" fill="#FFF3D6"/><circle r="6" fill="#8E2A4A"/></g>`)).join("")
  ),
  "fleuve.png": svg("#FCE3C1", '<circle cx="232" cy="66" r="26" fill="#F08A3C"/><path d="M0 100h320v100H0Z" fill="#3B7EA1"/><path d="M0 100q60-26 120-8t200 0v12H0Z" fill="#4B7B45"/><path d="M84 146h128q-12 22-36 22h-56q-24 0-36-22Z" fill="#5D3A22"/><path d="M20 134h60M226 130h70M30 184h80M220 184h72" stroke="#A9D0E2" stroke-width="4" stroke-linecap="round"/>'),
};

const HEAD =
  '<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:"><meta name="viewport" content="width=device-width"><base href="about:srcdoc">';

export function previewDoc(code: string): string {
  return (
    HEAD +
    code
      .replace(/(\bsrc\s*=\s*)(["'])([\w-]+\.png)\2/gi, (all, src: string, q: string, file: string) => (IMAGES[file.toLowerCase()] ? `${src}${q}${IMAGES[file.toLowerCase()]}${q}` : all))
      // Un lien vers un autre site ou un numéro ne doit rien ouvrir dans l'aperçu.
      .replace(/(<a\b[^>]*?\bhref\s*=\s*)(["'])(?!#)[^"']*\2/gi, '$1$2#$2')
  );
}
