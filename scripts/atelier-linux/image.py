"""Assemble le petit Linux de l'atelier libre (/linux/atelier) à partir des paquets officiels d'Alpine Linux.

    python -I scripts/atelier-linux/image.py <dossier des téléchargements> <dossier de sortie>

Tout se fait en mémoire : rien de téléchargé n'est exécuté. Résultat : `noyau.bin` et `disque.cpio`, que
`photo.mjs` démarre une fois pour en garder une « photo » déjà allumée. Voir README.md dans ce dossier.
"""
import glob, gzip, io, os, sys, tarfile

src, out = sys.argv[1], sys.argv[2]
files = {}  # chemin -> (mode, uid, gid, contenu)
S_DIR, S_REG, S_LNK, S_CHR = 0o040000, 0o100000, 0o120000, 0o020000
kernel = None
# La carte réseau, dans l'ordre où /init les charge.
DRIVERS = ("failover", "net_failover", "virtio_net")


def put(path, mode, data=b"", uid=0, gid=0):
    parts = path.split("/")
    for i in range(1, len(parts)):
        files.setdefault("/".join(parts[:i]), (S_DIR | 0o755, 0, 0, b""))
    files[path] = (mode, uid, gid, data)


def unpack(archive):
    global kernel
    with tarfile.open(archive, "r:gz") as t:
        for m in t:
            name = os.path.normpath(m.name).replace("\\", "/").lstrip("/")
            if name in (".", "") or (name.startswith(".") and "/" not in name):
                continue  # .PKGINFO, .SIGN… : ils parlent du paquet, pas du système
            if "linux-virt" in os.path.basename(archive):
                if name.startswith("boot/vmlinuz"):
                    kernel = t.extractfile(m).read()
                elif name.startswith("boot/config"):
                    open(os.path.join(out, "config.txt"), "wb").write(t.extractfile(m).read())
                elif os.path.basename(name).removesuffix(".ko.gz") in DRIVERS:
                    put("lib/modules/" + os.path.basename(name)[:-3], S_REG | 0o644, gzip.decompress(t.extractfile(m).read()))
                continue
            if m.isdir():
                put(name, S_DIR | m.mode, uid=m.uid, gid=m.gid)
            elif m.issym():
                put(name, S_LNK | 0o777, m.linkname.encode())
            elif m.islnk():
                put(name, *(lambda f: (f[0], f[3], f[1], f[2]))(files[os.path.normpath(m.linkname).replace("\\", "/")]))
            elif m.isfile():
                put(name, S_REG | m.mode, t.extractfile(m).read(), m.uid, m.gid)


for archive in sorted(glob.glob(src + "/alpine-minirootfs-*.tar.gz")) + sorted(glob.glob(src + "/*.apk")):
    unpack(archive)
USELESS = ("usr/share/man", "usr/share/doc", "usr/include", "usr/lib/engines", "usr/lib/ossl", "usr/share/perl5", "usr/bin/git-shell",
           "usr/libexec/git-core/git-http-push", "usr/libexec/git-core/git-http-fetch", "usr/libexec/git-core/mergetools")
for useless in [p for p in files if p.startswith(USELESS)]:
    del files[useless]

# --- Nos réglages ----------------------------------------------------------------------------------------------
here = os.path.join(os.path.dirname(os.path.abspath(sys.argv[0])), "systeme")
for root, _, names in os.walk(here):
    for n in names:
        full = os.path.join(root, n)
        path = os.path.relpath(full, here).replace("\\", "/")
        data = open(full, "rb").read().replace(b"\r\n", b"\n")
        home = path.startswith("home/kya/")
        mode = 0o755 if data.startswith(b"#!") else 0o440 if path.startswith("etc/sudoers.d/") else 0o644
        if home:
            for i in range(2, len(path.split("/"))):
                files.setdefault("/".join(path.split("/")[:i]), (S_DIR | 0o755, 1000, 1000, b""))
        put(path, S_REG | mode, data, *((1000, 1000) if home else (0, 0)))
for name in "ping apt apt-get systemctl journalctl ufw ssh scp docker python3".split():
    put("usr/local/bin/" + name, S_LNK | 0o777, b"absent")
for name in ("wget", "curl"):
    put("usr/local/bin/" + name, S_LNK | 0o777, b"web")
append = {"etc/passwd": "kya:x:1000:1000:Kya:/home/kya:/bin/sh\n", "etc/shadow": "kya:!:20000:0:99999:7:::\n", "etc/group": "kya:x:1000:\n"}
for path, line in append.items():
    mode, uid, gid, data = files[path]
    files[path] = (mode, uid, gid, data + line.encode())
put("dev/console", S_CHR | 0o600)
# « !pyc » : sans les fichiers précalculés de Python, qui doublent la durée de « apk add python3 ».
mode, uid, gid, data = files["etc/apk/world"]
files["etc/apk/world"] = (mode, uid, gid, data + b"!pyc\n")


def cpio():
    b = io.BytesIO()

    def entry(ino, name, mode, uid, gid, data, rdev=(0, 0)):
        n = name.encode() + b"\0"
        head = "070701" + "".join(f"{v:08x}" for v in (ino, mode, uid, gid, 1, 1798000000, len(data), 0, 0, *rdev, len(n), 0))
        b.write(head.encode() + n)
        b.write(b"\0" * (-b.tell() % 4) + data)
        b.write(b"\0" * (-b.tell() % 4))

    for i, (name, (mode, uid, gid, data)) in enumerate(sorted(files.items()), 1):
        entry(i, name, mode, uid, gid, data, (5, 1) if name == "dev/console" else (0, 0))
    entry(0, "TRAILER!!!", 0, 0, 0, b"")
    return b.getvalue()


image = cpio()
open(os.path.join(out, "noyau.bin"), "wb").write(kernel)
open(os.path.join(out, "disque.cpio"), "wb").write(image)
print(f"noyau {len(kernel) / 1e6:.1f} Mo, disque {len(image) / 1e6:.1f} Mo, {len(files)} fichiers")
