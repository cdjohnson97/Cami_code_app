import { describe, expect, it } from "vitest";
import { verifyNewCompletions } from "@/lib/cloud/verifyCompletions";
import { DOCKER_CHAPTERS, DOCKER_MISSIONS, dockerWords, findDockerMission, visit } from "@/lib/docker/course";
import { LINUX_MISSIONS, linuxWords, MAX_LINUX, playLinux } from "@/lib/linux/course";
import { replay, run, textAt, writeLine, type LinuxState } from "@/lib/linux/sim";
import { pathFor, routeForTarget } from "@/lib/routes";

/** Les erreurs voulues : c'est la leçon de la mission. */
const WANTED = [/serveur:9000$/, /-p 8080:80 nginx$/, /^docker compose config$/, /^python3 boutique\/app\.py$/];
describe("les missions Docker", () => {
  it.each(DOCKER_MISSIONS.map((m) => [m.id, m] as const))("%s : pas réussie au départ, réussie avec la solution", (_id, m) => {
    const before = playLinux(m, []);
    expect(before.goals, "au départ").not.toContain(true);
    const end = playLinux(m, m.solution);
    let s = m.start();
    const log: string[] = [];
    for (const l of m.solution) {
      const r = run(s, l);
      log.push(`$ ${l}`, ...r.out.map((x) => x.text));
      if (r.error && !WANTED.some((w) => w.test(l))) expect.fail(log.join("\n"));
      s = r.state;
    }
    expect(end.goals, log.join("\n")).toEqual(m.goals.map(() => true));
    expect(m.solution.join("\n").length).toBeLessThan(MAX_LINUX / 4);
  });
  it("identifiants bien rangés, textes sans astérisques ni « IA »", () => {
    expect(new Set(DOCKER_MISSIONS.map((m) => m.id)).size).toBe(DOCKER_MISSIONS.length);
    for (const c of DOCKER_CHAPTERS) {
      for (const m of c.missions) expect(m.id.startsWith(`${c.id}-`)).toBe(true);
      expect(JSON.stringify([c.intro, c.real, c.missions.map((m) => [m.text, m.win, m.hints])])).not.toMatch(/\*\*|\bIA\b/);
    }
  });
});

const start = (id: string) => findDockerMission(id)!.start();
const after = (s: LinuxState, ...l: string[]) => replay(s, l);
const show = (s: LinuxState, l: string) => run(s, l).out.map((x) => x.text).join("\n");
const write = (name: string, t: string) => writeLine(`/home/kya/boutique/${name}`, t);

it("un raccourci ou une moitié de réponse ne suffit pas", () => {
  const fails = (id: string, ...l: string[]) => expect(playLinux(findDockerMission(id)!, l).done, l.join(" ; ")).toBe(false);
  fails("docker-1-3", "python3 boutique/app.py");
  fails("docker-2-2", "docker ps -a", "docker rm -f vieux essai web");
  fails("docker-2-6", "docker run -d --name carnet redis", "docker exec carnet redis-cli set mangues 12", "docker rm -f carnet", "docker run -d --name carnet redis", "docker exec carnet redis-cli get mangues");
  fails("docker-3-5", write("app.py", "x = 1"), "docker build -t boutique .");
  fails("docker-3-6", write("Dockerfile", "FROM python:3.12-slim\nWORKDIR /app\nCOPY . .\nUSER kya\nCMD [\"python\", \"app.py\"]"), "docker build -t boutique .");
  fails("docker-4-3", "docker compose down", "docker compose up -d", "curl localhost:8080");
  fails("docker-6-4", "docker compose logs site", "docker compose down -v", write("compose.yaml", textAt(start("docker-6-3"), "/home/kya/boutique/compose.yaml", "serveur")!), "docker compose up -d");
});

it("une autre façon de faire passe aussi", () => {
  const wins = (id: string, ...l: string[]) => expect(playLinux(findDockerMission(id)!, l).goals, l.join(" ; ")).not.toContain(false);
  wins("docker-2-1", "docker run --detach --name=web --publish=8080:80 nginx:alpine", "curl localhost:8080");
  wins("docker-2-5", "docker run -d --name web -p 8080:80 -v $(pwd)/site:/usr/share/nginx/html:ro nginx", 'echo "<h1>Albertine</h1> 250 FCFA" > site/index.html');
  wins("docker-6-1", "docker build -t boutique .", "docker tag boutique registre.example/albertine/boutique:1.0", "docker push registre.example/albertine/boutique:1.0");
  // Revenir à la version d'avant, au lieu de réparer la nouvelle.
  const back = textAt(start("docker-6-4"), "/home/kya/boutique/compose.yaml", "serveur")!.replace(":1.2", ":1.1");
  wins("docker-6-4", "docker logs boutique-site-1", write("compose.yaml", back), "docker compose up -d");
});

describe("le faux Docker", () => {
  const pc = () => start("docker-2-1");
  it("une boîte est fermée, seule la porte publiée mène dedans", () => {
    const s = after(pc(), "docker run -d --name a nginx", "docker run -d --name b -p 127.0.0.1:9000:80 nginx");
    expect(run(s, "curl localhost:80").error).toBe(true);
    expect(run(s, "curl localhost:9000").error).toBe(false);
    expect(visit(s, 9000)).toBe(""); // réservée à l'ordinateur lui-même
    expect(run(after(s, "docker stop b"), "curl localhost:9000").error).toBe(true);
  });
  it("les noms ne marchent que sur un réseau créé exprès, et localhost est la boîte elle-même", () => {
    const s = after(start("docker-4-1"), "docker run -d --name base redis", "docker run -d --name site -p 8080:5000 -e BASE=base boutique");
    expect(show(s, "curl localhost:8080")).toContain("500");
    expect(show(after(s, "curl localhost:8080"), "docker logs site")).toContain("Name or service not known");
    const ok = after(s, "docker network create n", "docker network connect n base", "docker network connect n site");
    expect(show(ok, "curl localhost:8080")).toContain("Visite n° 1");
    expect(show(ok, "docker exec site ping base")).toContain("64 bytes");
  });
  it("la recette : erreurs expliquées, étapes en mémoire, plusieurs étages", () => {
    const s = start("docker-3-2"), build = (t: string) => show(after(s, write("Dockerfile", t)), "docker build -t x .");
    expect(show(s, "docker build -t x .")).toContain("failed to read dockerfile");
    expect(build("FORM nginx")).toContain("unknown instruction: FORM");
    expect(build("COPY . .")).toContain("FROM");
    expect(build("FROM nginxx")).toContain("n’existe pas");
    expect(build("FROM nginx\nCOPY rien.txt /")).toContain('"/rien.txt": not found');
    expect(build("FROM nginx\nRUN pip install flask")).toContain("pip: not found");
    expect(build("FROM python:3.12-slim\nRUN pip install -r requirements.txt")).toContain("No such file");
    expect(build("FROM python:3.12-slim\nCMD ['python', 'app.py']")).toContain("guillemets doubles");
    const two = after(s, write("Dockerfile", "FROM python:3.12 AS atelier\nWORKDIR /src\nCOPY . .\nFROM nginx\nCOPY --from=atelier /src/app.py /usr/share/nginx/html/index.html"), "docker build -t x .", "docker run -d -p 8080:80 x");
    expect(visit(two, 8080)).toContain("Flask");
  });
  it("Compose ne refait que ce qui a changé, et down garde les volumes", () => {
    const s = start("docker-6-3");
    const there = after(s, "ssh kya@serveur", "cd boutique");
    expect(show(there, "docker compose up -d")).not.toContain("Recreated");
    expect(show(after(there, "docker compose down", "docker compose up -d"), "curl localhost")).toContain("Commandes : 42");
    expect(show(after(there, "docker compose down -v", "docker compose up -d"), "curl localhost")).toContain("Commandes : 0");
  });
  it("Kubernetes garde les bonnes copies quand la nouvelle version n'existe pas", () => {
    const s = after(start("docker-5-4"), "kubectl set image deployment/boutique boutique=registre.example/albertine/boutique:9.9");
    expect(show(s, "kubectl get pods")).toContain("ImagePullBackOff");
    expect(show(s, "curl localhost:30080")).toContain("Boutique 1.1");
    expect(run(s, "kubectl rollout status deployment/boutique").state.code).toBe(1);
    expect(run(s, "kubectl scale deployment boutique --replicas=9999").error).toBe(true);
  });
  it("sans Docker (parcours Linux), la commande n'existe pas", () => {
    const s = LINUX_MISSIONS[0].start();
    for (const c of ["docker ps", "kubectl get pods", "python3 x.py"]) expect(show(s, c)).toContain("commande introuvable");
    expect(linuxWords(s)).not.toContain("docker");
  });
  it("l'ancien état n'est jamais modifié", () => {
    for (const [id, ...l] of [["docker-4-3", "curl localhost:8080", "docker compose down -v", "docker exec boutique-base-1 redis-cli set a 1"], ["docker-5-1", "curl localhost:30080", "kubectl scale deployment boutique --replicas=4"], ["docker-6-1", "docker build -t registre.example/x:1 . && docker push registre.example/x:1"]]) {
      const s = start(id), before = JSON.stringify(s);
      for (const x of l) run(s, x);
      visit(s, 8080);
      expect(JSON.stringify(s)).toBe(before);
    }
  });
  it("rien ne plante, même avec des lignes bizarres", () => {
    let s = start("docker-5-2");
    for (const l of ["docker", "docker compose", "docker compose up", "docker run", "docker run -p", "docker run -p 1:2:3:4 nginx", "docker run -v", "docker run -v :: nginx", "docker run --name __proto__ nginx", "docker run -e __proto__=1 nginx env", "docker rm", "docker rm __proto__", "docker exec", "docker exec x", "docker logs constructor", "docker tag a", "docker push", "docker pull", "docker rmi toString", "docker volume", "docker volume create __proto__", "docker volume rm constructor", "docker network rm bridge", "docker build", "docker build -t", "docker build .", "docker inspect x", "docker history", "docker system prune -a", "docker image", "docker container", "kubectl", "kubectl get", "kubectl get constructor", "kubectl delete pod", "kubectl apply", "kubectl apply -f rien", "kubectl set image", "kubectl set image deployment/boutique x", "kubectl rollout", "kubectl logs", "kubectl logs deployment/boutique", "kubectl describe pod x", "curl localhost:99999", "curl localhost:30080/../..", "python3", "python3 /", "$(pwd"]) s = run(s, l).state;
    for (const t of ["", "x", "- a", "services:", "services:\n  a:", "services:\n  a: 3", "services:\n  - a", "services:\n  __proto__:\n    image: nginx", "services:\n  constructor:\n    image: nginx", "a: [", 'a: "', "services:\n  a:\n    image: nginx\n    depends_on: [a]", "services:\n  a:\n    image: nginx\n    ports: 80", "\tservices:", "services:\n  a:\n    image: Ngi nx"]) {
      s = run(s, writeLine("/home/kya/compose.yaml", t)).state;
      s = run(s, "docker compose up -d").state;
      s = run(s, "kubectl apply -f compose.yaml").state;
    }
    expect(run(s, "docker ps -a").error).toBe(false);
  });
  it("des lignes faites pour épuiser le serveur restent rapides", () => {
    const big = "a: b\n".repeat(2) + "x".repeat(3500);
    const evil = [write("Dockerfile", "FROM python:3.12\nCOPY . .\n" + "COPY . /b/\n".repeat(200)), ...Array.from({ length: 40 }, (_, i) => write(`f${i}`, big)), ...Array.from({ length: 60 }, () => "docker build --no-cache -t x ."), ...Array.from({ length: 60 }, () => "docker run -d python:3.12 sleep infinity"), ...Array.from({ length: 60 }, () => "docker ps -a")];
    const t = Date.now();
    playLinux(findDockerMission("docker-3-2")!, evil);
    expect(Date.now() - t).toBeLessThan(4000);
  });
});

it("la partie a ses adresses, et le serveur revérifie", () => {
  expect(pathFor(routeForTarget("docker-2"))).toBe("/docker/docker-2");
  const code = { "docker-1-4": "docker run hello-world\ndocker images", "docker-2-1": "docker ps" };
  expect(verifyNewCompletions({ completed: { "docker-1-4": true, "docker-2-1": true }, code }, {}).rejected).toEqual(["docker-2-1"]);
  expect(dockerWords(start("docker-2-2"))).toEqual(expect.arrayContaining(["vieux", "docker compose", "nginx"]));
});
