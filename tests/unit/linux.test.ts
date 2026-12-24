import { describe, expect, it } from "vitest";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { findLinuxMission, LINUX_CHAPTERS, LINUX_MISSIONS, linuxReadable, linuxWords, MAX_LINUX, playLinux } from "@/lib/linux/course";
import { at, boot, file, glob, listing, machine, matches, modeText, openedText, promptOf, replay, resolve, run, seat, textAt, writeLine, type LinuxState } from "@/lib/linux/sim";
import { pathFor, routeForTarget, routeFromPath } from "@/lib/routes";

const show = (s: LinuxState, l: string) => run(s, l).out.filter((x) => x.kind !== "dim").map((x) => x.text).join("\n");
const pc = (files: Record<string, string> = {}) => boot({ pc: machine("portable", ["kya", "awa"], Object.fromEntries(Object.entries(files).map(([k, t]) => [`/home/kya/${k}`, file(t)]))), serveur: machine("serveur", ["kya"]) });
const after = (s: LinuxState, ...l: string[]) => replay(s, l);

describe("les missions Linux", () => {
  it.each(LINUX_MISSIONS.map((m) => [m.id, m] as const))("%s : pas réussie au départ, réussie avec la solution", (_id, m) => {
    expect(playLinux(m, []).goals.every((g) => !g || m.goals.length > 1)).toBe(true);
    expect(playLinux(m, []).done).toBe(false);
    const end = playLinux(m, m.solution);
    expect(end.goals, JSON.stringify(m.goals.map((g) => g.label))).toEqual(m.goals.map(() => true));
    expect(m.solution.join("\n").length).toBeLessThan(MAX_LINUX / 4);
    // Seule erreur voulue : « crontab -l » avant la première tâche.
    let s = m.start();
    for (const l of m.solution) { const r = run(s, l); if (l !== "crontab -l") expect(r.error, `${l} → ${r.out.map((x) => x.text).join(" ")}`).toBe(false); s = r.state; }
  });

  it("identifiants bien rangés, textes sans astérisques ni « IA »", () => {
    expect(new Set(LINUX_MISSIONS.map((m) => m.id)).size).toBe(LINUX_MISSIONS.length);
    for (const c of LINUX_CHAPTERS) {
      for (const m of c.missions) expect(m.id.startsWith(`${c.id}-`)).toBe(true);
      expect(JSON.stringify([c.intro, c.real, c.missions.map((m) => [m.text, m.win, m.hints])])).not.toMatch(/\*\*|\bIA\b/);
    }
  });

  it("un raccourci dangereux ne suffit pas", () => {
    const fails = (id: string, ...l: string[]) => expect(playLinux(findLinuxMission(id)!, l).done, l.join(" ; ")).toBe(false);
    fails("linux-2-3", 'echo "safou" > courses.txt', "echo Kya > prenom.txt");
    fails("linux-2-4", "rm -r telechargements");
    fails("linux-4-5", "chmod -R 700 /srv/site");
    fails("linux-5-1", "ps aux", "kill 1377", "kill 1204");
    fails("linux-6-4", "sudo ufw enable", "sudo ufw allow 22", "sudo ufw allow 80");
    fails("linux-7-5", "df -h", "sudo rm -r /var/log/boutique", "sudo systemctl restart nginx");
    fails("linux-7-5", "df -h", "sudo systemctl restart nginx");
  });

  it("une autre façon de faire passe aussi", () => {
    const wins = (id: string, ...l: string[]) => expect(playLinux(findLinuxMission(id)!, l).goals, l.join(" ; ")).not.toContain(false);
    wins("linux-1-2", "cd cours", "cd marche", "cat prix.txt", "cd ../..");
    wins("linux-3-2", "grep ERREUR journal.log > erreurs.txt", "wc -l < erreurs.txt", "grep -c ERREUR journal.log > nombre.txt");
    wins("linux-4-1", "ls -la", "chmod go-rwx journal-intime.txt");
    wins("linux-7-5", "df -h", "sudo rm /var/log/boutique/debug.log && sudo systemctl start nginx");
    wins("linux-7-2", "scp index.html kya@serveur:/tmp", "ssh kya@serveur", "sudo mv /tmp/index.html /var/www/html/index.html", "exit", "curl -I serveur");
  });
});

describe("le Linux simulé", () => {
  it("chemins, motifs et recherche", () => {
    expect(resolve("/home/kya", "/home/kya", "../awa/./x")).toBe("/home/awa/x");
    expect(resolve("/", "/home/kya", "../../..")).toBe("/");
    expect([glob("*.txt", "a.txt"), glob("a?c*", "abcd"), glob("*.txt", "a.txt.bak"), glob("*a*b*c", "xxaxxbxxc")]).toEqual([true, true, false, true]);
    expect([matches("^08", "08:01"), matches("e$", "fine"), matches("a.*c", "abc"), matches("c.*a", "abc"), matches("^ab$", "abc")]).toEqual([true, true, true, false, false]);
  });

  it("une recherche piégée reste rapide", () => {
    const t = Date.now();
    glob("*a".repeat(200) + "b", "a".repeat(4000));
    matches("a.*".repeat(200) + "b", "a".repeat(4000));
    expect(Date.now() - t).toBeLessThan(500);
  });

  it("tubes, redirections, enchaînements, variables et guillemets", () => {
    const s = pc({ "a.txt": "b\na\nb" });
    expect(show(s, "sort a.txt | uniq -c | sort -nr | head -n 1").trim()).toBe("2 b");
    expect(textAt(after(s, "echo un > x", "echo deux >> x"), "/home/kya/x")).toBe("un\ndeux");
    expect(show(s, "cat rien || echo sauvé")).toBe("sauvé\ncat: rien: Aucun fichier ou dossier de ce nom");
    expect(show(s, "cat rien && echo non")).not.toContain("non");
    expect(show(s, "echo \"$USER\" '$USER' $HOME; pwd")).toBe("kya $USER /home/kya\n/home/kya");
    expect(show(s, "wc -l < a.txt")).toBe("3");
    expect(run(s, "wc -l < rien").error).toBe(true);
    expect(run(s, 'echo "oubli').error).toBe(true);
    expect(run(s, "ls |").error).toBe(true);
    expect(run(s, "cat > ").error).toBe(true);
    expect(show(after(s, "touch b.txt"), "ls *.txt")).toBe("a.txt  b.txt");
    expect(textAt(after(s, "sort a.txt > a.txt"), "/home/kya/a.txt")).toBe(""); // comme le vrai
  });

  it("l'ancien état n'est jamais modifié", () => {
    const s = pc({ "a.txt": "x" });
    const before = JSON.stringify(s);
    for (const l of ["rm a.txt", "mkdir d", "sudo adduser bob", "sudo ufw enable", "cd /", "ssh kya@serveur"]) run(s, l);
    expect(JSON.stringify(s)).toBe(before);
  });

  it("les droits protègent, sudo passe", () => {
    const s = pc({ "a.txt": "x" });
    expect(show(s, "cat /root/x")).toContain("Permission non accordée");
    expect(show(s, "ls /home/awa")).toContain("Permission non accordée");
    expect(show(s, "touch /etc/x")).toContain("Permission non accordée");
    expect(run(s, "echo x > /etc/hostname").error).toBe(true);
    expect(run(s, "chown awa a.txt").error).toBe(true);
    expect(run(s, "sudo touch /etc/x").error).toBe(false);
    // La redirection se fait sans sudo, comme dans la vraie vie.
    expect(run(s, "sudo echo x > /etc/hostname").error).toBe(true);
    const t = after(s, "chmod 000 a.txt");
    expect(run(t, "cat a.txt").error).toBe(true);
    expect(modeText(at(after(s, "chmod u=rwx,go=rx a.txt"), "/home/kya/a.txt")!)).toBe("-rwxr-xr-x");
    const bob = after(s, "sudo adduser bob", "sudo -i", "su - bob");
    expect(seat(bob).user).toBe("bob");
    expect(show(bob, "sudo ls")).toContain("sudoers");
  });

  it("scripts, archives et dossier courant", () => {
    const s = after(pc({ "s.sh": "cd /\necho fini $1", "d/a.txt": "A" }), "chmod +x s.sh");
    expect(show(s, "./s.sh ok")).toBe("fini ok");
    expect(seat(after(s, "./s.sh")).cwd).toBe("/home/kya");
    expect(run(after(s, 'echo "./s.sh" > s.sh'), "./s.sh").error).toBe(true); // s'appelle lui-même
    const t = after(s, "tar -czf d.tar.gz d", "rm -r d", "tar -xzf d.tar.gz");
    expect(textAt(t, "/home/kya/d/a.txt")).toBe("A");
    expect(seat(after(s, "cd d", "mv ../d ../e")).cwd).toBe("/home/kya/e");
    expect(run(after(s, "cd d"), "rm -r ../d").error).toBe(true);
  });

  it("l'éditeur garde les droits, et la crontab est vérifiée", () => {
    const s = pc({ "a.txt": "x" });
    const open = run(s, "sudo nano /etc/hostname").open!;
    expect(openedText(s, open)).toBe("portable");
    expect(textAt(run(s, writeLine(open, "neuf")).state, "/etc/hostname")).toBe("neuf");
    expect(run(s, writeLine("/etc/hostname", "x")).error).toBe(true);
    expect(run(s, writeLine("crontab", "0 2 * * /x.sh")).error).toBe(true);
    expect(run(s, ':ecrire /home/kya/z "\\u0000tar{"').error).toBe(false);
    expect(run(after(s, ':ecrire /home/kya/z "\\u0000tar{"'), "tar -tzf z").error).toBe(true);
    expect(run(s, ":ecrire x pas-du-json").error).toBe(true);
  });

  it("ssh : pare-feu, clés, mots de passe", () => {
    const s = pc();
    expect(promptOf(after(s, "ssh kya@serveur", "cd /var/log"))).toBe("kya@serveur:/var/log$");
    const shut = after(s, "ssh kya@serveur", "sudo ufw enable", "exit");
    expect(run(shut, "ssh kya@serveur").error).toBe(true);
    const strict = after(s, "ssh kya@serveur", writeLine("sudo /etc/ssh/sshd_config", "PasswordAuthentication no"), "sudo systemctl restart ssh", "exit");
    expect(show(strict, "ssh kya@serveur")).toContain("publickey");
    expect(show(s, "ssh kya@ailleurs")).toContain("Nom ou service inconnu");
    expect(run(s, "exit").error).toBe(true);
  });

  it("rien ne plante, même avec des lignes bizarres", () => {
    let s = pc({ "a.txt": "x" });
    for (const l of ["", "   ", "|", "&&", ">", "constructor", "__proto__", "sudo", "sudo sudo sudo ls", "cd __proto__", "id constructor", "systemctl status toString", "man __proto__", "grep", "find -name", "head -n x a.txt", "tail -n -5 a.txt", "chmod x a.txt", "chmod 999 a.txt", "kill abc", "tar", "tar -czf", "cp a.txt", "mv a.txt a.txt", "mkdir", "rm -rf /", "sudo rm -rf /", "ls -Z", "echo $", "echo $(date", "curl", "ssh @", "scp a b", "crontab", "ufw", "usermod -aG", "*", "cat *", "less", "nano", "nano /", "2> x", "sleep 1 &", "x".repeat(5000), "echo é '👋🏾'"]) s = run(s, l).state;
    expect(listing(s).length).toBeGreaterThan(0);
  });

  it("Tab propose les fichiers et les chemins", () => {
    const words = linuxWords(pc({ "cours/a.txt": "x" }));
    for (const w of ["cours", "cours/a.txt", "/etc/hostname", "systemctl"]) expect(words).toContain(w);
  });
});

it("la partie a ses adresses, et le serveur revérifie", () => {
  expect(pathFor(routeForTarget("linux-2"))).toBe("/linux/linux-2");
  expect(routeFromPath("/linux/linux-7")).toEqual({ view: "linux", partChapter: "linux-7" });
  const code = { "linux-1-1": "pwd\nls", "linux-1-2": "pwd" };
  expect(verifyNewCompletions({ completed: { "linux-1-1": true, "linux-1-2": true }, code }, {}).rejected).toEqual(["linux-1-2"]);
  expect(linuxReadable(writeLine("crontab", "0 2 * * * x"))).toContain("crontab -e");
});

it("des lignes faites pour épuiser le serveur restent rapides", () => {
  const evil = ["echo " + "a".repeat(900) + " > a", "cat a a a a > b", ...Array.from({ length: 60 }, (_, i) => `cp b f${i}`), ...Array.from({ length: 200 }, () => "cat " + "* ".repeat(30) + "| grep -v " + "a\\|".repeat(40) + "| sort | sort")];
  const t = Date.now();
  playLinux(LINUX_MISSIONS[0], evil);
  expect(Date.now() - t).toBeLessThan(4000);
});
