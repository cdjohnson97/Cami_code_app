# Le vrai Linux de l'atelier libre

`/vrai-linux` allume un vrai petit Alpine Linux dans le navigateur avec [v86](https://github.com/copy/v86). Ce dossier refabrique
`public/atelier-linux/`. À refaire seulement pour changer le système (`systeme/`) ou une version.

1. Télécharger dans un dossier vide, depuis `https://dl-cdn.alpinelinux.org/alpine/v3.25/` (x86), et vérifier les empreintes :
   `alpine-minirootfs-3.25.1`, `linux-virt-7.3.11-r0`, `nano-9.4-r0`, `libncursesw` et `ncurses-terminfo-base` 6.6, `sudo-1.9.17_p2-r4`, `tree-2.3.2-r0`,
   `git-2.56.1-r0` et ses bibliothèques : `pcre2-10.49-r0`, `libcurl-8.24.0-r0`, `libexpat-2.11.0-r0`, `brotli-libs-1.2.1-r0`, `c-ares-1.34.9-r0`,
   `libidn2-2.3.8-r0`, `libpsl-0.21.5-r3`, `libunistring-1.4.2-r0`, `nghttp2-libs-1.71.0-r0`, `zstd-libs-1.6.0-r1`.
2. Dans un autre dossier : `libv86.mjs` et `v86.wasm` du paquet npm `v86@0.5.494`, `seabios.bin` et `vgabios.bin` du dépôt de v86.
3. `python -I scripts/atelier-linux/image.py <téléchargements> <image>` : assemble le noyau et le disque, en mémoire.
4. `node scripts/atelier-linux/photo.mjs <v86> <image> public/atelier-linux` : allume le système une fois et garde sa mémoire.

La photo ne marche qu'avec la même version de v86 la même mémoire et la même carte réseau (`src/lib/linux/machine.ts`).
Si une version change, mets à jour `public/atelier-linux/LICENCES.txt` (obligation des licences GPL).
