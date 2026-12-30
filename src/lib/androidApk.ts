/** L'appli Android proposée sur le site. À changer à chaque nouvel APK (`npm run android:apk`) ; `size` en Mo. */
export const ANDROID_APK = { url: "/telechargements/kyacode.apk", version: "0.2.3", size: 17 };

/** Le logiciel Windows : trop gros pour le dépôt (100 Mo au plus), il est joint à une « release » GitHub (voir CLAUDE.md). */
export const WINDOWS_APP = {
  url: "https://github.com/cdjohnson97/Cami_code_app/releases/download/v0.2.3/KyaCode-Setup-0.2.3.exe",
  version: "0.2.3",
  size: 125,
};

export const onAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
