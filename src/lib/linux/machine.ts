// Le vrai Linux de l'atelier libre : v86 imite un ordinateur dans le navigateur, et `etat.bin.gz` est la mémoire d'un
// petit Alpine déjà allumé. Fabrication : scripts/atelier-linux/README.md. Rien n'est téléchargé avant le premier clic.

const BASE = "/atelier-linux/";
/** Doit rester la mémoire choisie dans photo.mjs, sinon la photo ne se rallume pas. */
export const RAM = 192 * 1024 * 1024;
/** Ce que l'élève télécharge la première fois, en Mo (vérifié par tests/unit/atelierLinux.test.ts). */
export const DOWNLOAD_MB = 22;
/** Un écran assez large et une souris : sur téléphone, c'est trop lourd et trop lent (essai du 2026-12-24). */
export const COMPUTER = "(min-width: 768px) and (any-pointer: fine)";

export type Machine = {
  serial0_send(text: string): void;
  add_listener(event: string, f: (byte: number) => void): void;
  restore_state(state: ArrayBuffer): Promise<void>;
  run(): Promise<void>;
  stop(): Promise<void>;
  destroy(): Promise<void>;
};

/** Le port série transporte des octets : « é » en fait deux. */
export const toBytes = (text: string) => Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join("");

/** Première ligne envoyée à la machine rallumée : l'heure d'aujourd'hui et la taille du terminal, puis un écran propre. */
export const wakeUp = (seconds: number, rows: number, cols: number) => ` sudo date -s @${Math.floor(seconds)} >/dev/null; stty rows ${rows} cols ${cols}; clear; echo "Mbote ! Tape aide pour des idées."\n`;

export async function download(onProgress: (part: number) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  const res = await fetch(`${BASE}etat.bin.gz`, { signal });
  if (!res.ok || !res.body) throw new Error(`etat.bin.gz : ${res.status}`);
  const total = Number(res.headers.get("content-length")) || DOWNLOAD_MB * 1e6;
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let got = 0;
  const reader = res.body.getReader();
  for (let r = await reader.read(); !r.done; r = await reader.read()) {
    chunks.push(r.value);
    got += r.value.length;
    onProgress(Math.min(1, got / total));
  }
  return new Response(new Blob(chunks).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

export async function start(state: ArrayBuffer): Promise<Machine> {
  const url = `${BASE}libv86.mjs`;
  const { V86 } = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ url);
  const vm: Machine = new V86({
    wasm_path: `${BASE}v86.wasm`,
    memory_size: RAM,
    vga_memory_size: 1024 * 1024,
    autostart: false,
    disable_keyboard: true,
    disable_mouse: true,
    disable_speaker: true,
    // Ses demandes http:// partent vers notre relais (src/app/api/atelier). La même carte que dans photo.mjs.
    net_device: { type: "virtio", relay_url: "fetch", cors_proxy: "/api/atelier?url=" },
  });
  await new Promise<void>((ok) => vm.add_listener("emulator-ready", () => ok()));
  await vm.restore_state(state);
  return vm;
}
