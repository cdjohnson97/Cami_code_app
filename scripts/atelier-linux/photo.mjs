// Démarre l'image une fois, attend l'invite, puis garde la mémoire de l'ordinateur : une « photo » déjà allumée.
//   node scripts/atelier-linux/photo.mjs <dossier v86> <dossier de image.py> <dossier d'arrivée>
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const [v86, image, dest] = process.argv.slice(2).map((d) => resolve(d));
const { V86 } = await import(pathToFileURL(`${v86}/libv86.mjs`).href);
const buffer = (f) => ({ buffer: new Uint8Array(readFileSync(f)).buffer });
const vm = new V86({
  wasm_path: `${v86}/v86.wasm`,
  memory_size: +(process.env.RAM || 192) * 1024 * 1024,
  vga_memory_size: 1024 * 1024,
  bios: buffer(`${v86}/seabios.bin`),
  vga_bios: buffer(`${v86}/vgabios.bin`),
  bzimage: buffer(`${image}/noyau.bin`),
  initrd: buffer(`${image}/disque.cpio`),
  cmdline: "console=ttyS0 quiet tsc=reliable mitigations=off random.trust_cpu=on init_on_free=1 rdinit=/init",
  autostart: true,
  disable_speaker: true,
  // La même carte réseau que dans src/lib/linux/machine.ts, sinon la photo ne se rallume pas.
  net_device: { type: "virtio", relay_url: "fetch" },
});
let out = "";
vm.add_listener("serial0-output-byte", (b) => (out += String.fromCharCode(b)));
const until = (re, s) =>
  new Promise((ok, no) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (re.test(out)) (clearInterval(t), ok());
      else if (Date.now() - t0 > s * 1000) (clearInterval(t), no(new Error("pas de réponse :\n" + out.slice(-3000))));
    }, 50);
  });
const t0 = Date.now();
try {
  await until(/kya@atelier.*\$ (\x1b\[6n)?$/, 100);
  console.log("démarré en", ((Date.now() - t0) / 1000).toFixed(1), "s");
  const sh = async (c, s = 60) => { out = ""; vm.serial0_send(`${c}; echo "@""@$?"\n`); await until(/@@\d+/, s); return out.slice(out.indexOf("\n") + 1, out.indexOf("@@")).trim(); };
  if (process.env.ESSAI) for (const c of process.env.ESSAI.split("|| ")) console.log(`$ ${c}\n${await sh(c)}`);
  // init_on_free=1 : Linux remet à zéro la mémoire qu'il libère, donc la photo se compresse bien.
  await sh("sudo sh -c 'echo 3 > /proc/sys/vm/drop_caches'");
  // Écran propre, historique vide, et une nouvelle session qui attend sa première commande.
  out = ""; vm.serial0_send("rm -f ~/.ash_history; unset HISTFILE; clear; exit\n");
  await new Promise((r) => setTimeout(r, 3000));
  await until(/kya@atelier.*\$ (\x1b\[6n)?$/, 30);
  await vm.stop();
  const state = Buffer.from(await vm.save_state());
  const gz = gzipSync(state, { level: 9 });
  writeFileSync(`${dest}/etat.bin.gz`, gz);
  for (const f of ["libv86.mjs", "v86.wasm"]) writeFileSync(`${dest}/${f}`, readFileSync(`${v86}/${f}`));
  console.log("photo", (state.length / 1e6).toFixed(1), "Mo, à télécharger", (gz.length / 1e6).toFixed(1), "Mo");
} catch (e) {
  console.log(e.message);
  process.exitCode = 1;
}
process.exit();
