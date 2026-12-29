import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ANDROID_APK } from "@/lib/androidApk";

it("l'appli proposée est bien celle annoncée", () => {
  const apk = readFileSync(`public${ANDROID_APK.url}`);
  expect(apk.subarray(0, 2).toString()).toBe("PK");
  expect(Math.round(apk.length / 1e6)).toBe(ANDROID_APK.size);
  expect(readFileSync("android/app/build.gradle", "utf8")).toContain(`versionName "${ANDROID_APK.version}"`);
});
