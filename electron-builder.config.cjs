// Installeur Windows de KyaCode : npm run electron:build → ~/KyaCode-installeur/KyaCode Setup <version>.exe (voir scripts/electron-build.cjs)
// Le logiciel n'embarque que electron/ (son propre package.json) et le parcours construit (dist-embarque/).
module.exports = {
  appId: "com.kyacode.app",
  productName: "KyaCode",
  electronVersion: require("electron/package.json").version,
  directories: { app: "electron", output: "dist-electron", buildResources: "public/icons" },
  extraResources: [{ from: "dist-embarque", to: "dist-embarque" }],
  protocols: [{ name: "KyaCode", schemes: ["kyacode"] }],
  win: { target: "nsis", icon: "public/icons/icon-512.png" },
  nsis: { oneClick: false, allowToChangeInstallationDirectory: true, shortcutName: "KyaCode", createDesktopShortcut: true },
  publish: [{ provider: "github", owner: "cdjohnson97", repo: "Cami_code_app" }],
};
