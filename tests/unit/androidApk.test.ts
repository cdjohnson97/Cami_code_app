import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ANDROID_APK, WINDOWS_APP } from "@/lib/androidApk";

it("l'appli proposée est bien celle annoncée", () => {
  const apk = readFileSync(`public${ANDROID_APK.url}`);
  expect(apk.subarray(0, 2).toString()).toBe("PK");
  expect(Math.round(apk.length / 1e6)).toBe(ANDROID_APK.size);
  expect(readFileSync("android/app/build.gradle", "utf8")).toContain(`versionName "${ANDROID_APK.version}"`);
});

it("le lien Windows suit la version du logiciel", () => {
  const { version } = JSON.parse(readFileSync("electron/package.json", "utf8")) as { version: string };
  expect(WINDOWS_APP.version).toBe(version);
  expect(WINDOWS_APP.url.endsWith(`/v${version}/KyaCode-Setup-${version}.exe`)).toBe(true);
});
