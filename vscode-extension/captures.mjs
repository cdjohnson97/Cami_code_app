// `node captures.mjs` : refait les captures de VS Code de la page d'accueil (public/vitrine/vscode-*.webp).
import { spawn } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const here = fileURLToPath(new URL(".", import.meta.url));
const site = createRequire(join(here, "../package.json"));
const { chromium } = site("@playwright/test");
const sharp = site("sharp");
const out = join(here, "../public/vitrine");
mkdirSync(out, { recursive: true });
await build({ entryPoints: [join(here, "test/capture.ts")], bundle: true, outfile: join(here, "dist-test/capture.js"), platform: "node", format: "cjs", external: ["vscode"], alias: { "@": join(here, "../src") } });

const dir = join(tmpdir(), "kyacode-captures");
rmSync(dir, { recursive: true, force: true });
mkdirSync(join(dir, "user/User"), { recursive: true });
writeFileSync(join(dir, "user/User/settings.json"), JSON.stringify({
  "workbench.colorTheme": "Default Dark Modern", "window.autoDetectColorScheme": false, "workbench.startupEditor": "none", "editor.minimap.enabled": false, "editor.fontSize": 17, "editor.lineHeight": 1.65,
  "chat.disableAIFeatures": true, "chat.commandCenter.enabled": false, "window.commandCenter": false, "telemetry.telemetryLevel": "off", "update.mode": "none", "breadcrumbs.enabled": false, "workbench.layoutControl.enabled": false,
  "workbench.secondarySideBar.defaultVisibility": "hidden", "extensions.ignoreRecommendations": true, "terminal.integrated.fontSize": 15, "window.restoreWindows": "none", "git.enabled": false,
}));

let page;
const server = createServer(async (req, res) => {
  const name = req.url.slice(1);
  try {
    // sans la barre de titre (« Extension Development Host »)
    const { data } = await page.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 23, width: 1280, height: 737, scale: 1 } });
    await sharp(Buffer.from(data, "base64")).webp({ quality: 84 }).toFile(join(out, `vscode-${name}.webp`));
    console.log("✓", name);
  } catch (e) { console.log("✗", name, e.message); }
  res.end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const code = spawn(process.env.VSCODE_EXE ?? join(process.env.LOCALAPPDATA, "Programs/Microsoft VS Code/Code.exe"), [
  "--user-data-dir", join(dir, "user"), "--extensions-dir", join(dir, "ext"), "--disable-extensions", "--skip-welcome", "--disable-workspace-trust", "--remote-debugging-port=9339", "--locale=fr",
  `--extensionDevelopmentPath=${here}`, `--extensionTestsPath=${join(here, "dist-test/capture.js")}`,
], { env: { ...process.env, KYACODE_SHOT: `http://127.0.0.1:${server.address().port}` }, stdio: ["ignore", "ignore", "pipe"] });
code.stderr.on("data", (d) => /KYA|Error:/.test(String(d)) && console.log(String(d).slice(0, 300)));
const done = new Promise((r) => code.on("exit", r));
let browser;
for (let i = 0; i < 60 && !browser; i++) { await new Promise((r) => setTimeout(r, 1000)); browser = await chromium.connectOverCDP("http://127.0.0.1:9339").catch(() => null); }
let target;
for (let i = 0; i < 40 && !target; i++) { target = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes("workbench")); await new Promise((r) => setTimeout(r, 300)); }
page = await target.context().newCDPSession(target);
await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 760, deviceScaleFactor: 1.5, mobile: false });
console.log("fin", await done);
server.close();
process.exit(0);
