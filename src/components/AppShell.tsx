"use client";

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { isNewcomer, STORY_PATH } from "@/lib/landing";
import { HOME, routeFromPath, titleFor, STORY_VIEWS, type View } from "@/lib/routes";
import { Sidebar } from "./Sidebar";
import { HomePage } from "./HomePage";
import { ChapterPage } from "./ChapterPage";
import { NotificationCenter } from "./NotificationCenter";
import { ChapterTravelOverlay } from "./ChapterTravelOverlay";
import { detectWebgl, Mascot } from "./Mascot";
import { CloudSync } from "./CloudSync";
import { InstallBanner } from "./InstallBanner";
import { UpdatePrompt } from "./UpdatePrompt";
import { WhatsNew, useWhatsNewOpen } from "./WhatsNew";
import { BackButton } from "./BackButton";
import { WelcomeKya } from "./WelcomeKya";
import { ProfileOnboarding, useNeedsProfile } from "./ProfileOnboarding";
import { SketchCameo } from "./sketch/CitySketch";
import { MishkaCameo } from "./mishka/MishkaCameo";
import { MISHKA_READY } from "@/lib/mishkaAssets";
import { SplashScreen, shouldShowSplash } from "./SplashScreen";
import { registerServiceWorker } from "@/lib/pwa";

// Chargement différé (2026-12-13) : seules l'accueil et les chapitres sont dans le premier paquet ;
// les autres vues arrivent à la demande, puis sont toutes préchargées quand le navigateur est libre
// (le service worker les garde alors pour le hors-ligne).
const loaders = {
  JourneyMapPage: () => import("./JourneyMapPage").then((m) => ({ default: m.JourneyMapPage })),
  GlossaryPage: () => import("./GlossaryPage").then((m) => ({ default: m.GlossaryPage })),
  StatsPage: () => import("./StatsPage").then((m) => ({ default: m.StatsPage })),
  SandboxPage: () => import("./SandboxPage").then((m) => ({ default: m.SandboxPage })),
  CertificatePage: () => import("./CertificatePage").then((m) => ({ default: m.CertificatePage })),
  BadgesPage: () => import("./BadgesPage").then((m) => ({ default: m.BadgesPage })),
  AtelierPage: () => import("./AtelierPage").then((m) => ({ default: m.AtelierPage })),
  SettingsPage: () => import("./SettingsPage").then((m) => ({ default: m.SettingsPage })),
  KyaStoryPage: () => import("./kyaStory/KyaStoryPage").then((m) => ({ default: m.KyaStoryPage })),
  PseudoVoyage: () =>
    Promise.all([import("./kyaStory/KyaStoryPage"), import("./grandO/scenesPseudo"), import("@/lib/grandO/seen")]).then(([k, sc, seen]) => ({
      default: function PseudoVoyage() {
        return <k.StoryPlayer scenes={sc.PSEUDO_SCENES} exitTo="a-complexite" onOpen={() => seen.markVoyageSeen("a-complexite")} />;
      },
    })),
  PythonVoyage: () =>
    Promise.all([import("./kyaStory/KyaStoryPage"), import("./grandO/scenesPython"), import("@/lib/grandO/seen")]).then(([k, sc, seen]) => ({
      default: function PythonVoyage() {
        return <k.StoryPlayer scenes={sc.PYTHON_SCENES} exitTo="p-complexite" onOpen={() => seen.markVoyageSeen("p-complexite")} />;
      },
    })),
};
const JourneyMapPage = lazy(loaders.JourneyMapPage);
const GlossaryPage = lazy(loaders.GlossaryPage);
const StatsPage = lazy(loaders.StatsPage);
const SandboxPage = lazy(loaders.SandboxPage);
const CertificatePage = lazy(loaders.CertificatePage);
const BadgesPage = lazy(loaders.BadgesPage);
const AtelierPage = lazy(loaders.AtelierPage);
const SettingsPage = lazy(loaders.SettingsPage);
const KyaStoryPage = lazy(loaders.KyaStoryPage);
const PseudoVoyage = lazy(loaders.PseudoVoyage);
const PythonVoyage = lazy(loaders.PythonVoyage);

/** Pendant qu'une vue arrive : Kya qui patiente, sans secousse de mise en page. */
function ViewLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Chargement">
      <div className="h-10 w-10 animate-spin rounded-full border-[3px]" style={{ borderColor: "var(--line)", borderTopColor: "var(--accent)" }} />
    </div>
  );
}

export function AppShell() {
  const hydrated = useAppStore((s) => s.hydrated);
  const setHydrated = useAppStore((s) => s.setHydrated);
  const route = useAppStore((s) => s.route);
  const theme = useAppStore((s) => s.theme);
  const recordVisit = useAppStore((s) => s.recordVisit);
  const syncRoute = useAppStore((s) => s.syncRoute);
  const pathname = usePathname();
  const [splash, setSplash] = useState(shouldShowSplash);
  const reducedMotion = !!useReducedMotion();
  const whatsNewOpen = useWhatsNewOpen();
  const needsProfile = useNeedsProfile();
  // Compte connecté (ou session pas encore connue) : le prénom vient du compte ou du profil pas à pas,
  // pas de la fenêtre de bienvenue.
  const signedInOrChecking = useAuthStore((a) => cloudEnabled && (a.authLoading || !!a.user));
  const landedOnStory = useRef(false);
  const endSplash = useCallback(() => setSplash(false), []);

  // Les vues chargées à la demande sont toutes préchargées quand le navigateur est libre : la navigation
  // reste instantanée, et le service worker les a en cache pour le hors-ligne.
  useEffect(() => {
    if (!hydrated) return;
    const t = window.setTimeout(() => {
      for (const load of Object.values(loaders)) void load().catch(() => {});
    }, 2500);
    return () => window.clearTimeout(t);
  }, [hydrated]);

  // Mishka's 3D files, loaded once the app is idle: her visits and the chapter journey then start smoothly
  useEffect(() => {
    if (!MISHKA_READY || !hydrated || reducedMotion || !detectWebgl()) return;
    const t = window.setTimeout(() => {
      void import("./mishka/Mishka3D").then((m) => m.preloadMishka(useAppStore.getState().mishkaLook));
    }, 4000);
    return () => window.clearTimeout(t);
  }, [hydrated, reducedMotion]);

  useEffect(() => {
    // Wait for the persisted state to actually land before flipping `hydrated` — otherwise the
    // UI briefly renders with default state (e.g. the name gate re-appearing for a returning
    // visitor) until rehydration's async merge catches up a moment later.
    // The URL's view is applied in the same step, right before `hydrated`, so a deep link shows
    // its page straight away (no flash of the home page). It must NOT happen earlier: any store
    // update before rehydrate() makes the persist middleware write the default state over the
    // saved one in localStorage — i.e. opening a chapter link would wipe the learner's progress.
    // A brand-new visitor on the home page starts with « L'histoire de Kya » (lib/landing.ts):
    // the URL is replaced, so Back does not bounce them to a home page they never saw.
    Promise.resolve(useAppStore.persist.rehydrate()).finally(() => {
      if (window.location.pathname === "/" && isNewcomer(useAppStore.getState())) {
        window.history.replaceState(null, "", STORY_PATH);
        landedOnStory.current = true;
      }
      syncRoute(routeFromPath(window.location.pathname) ?? HOME);
      setHydrated();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The session is only known after hydration (CloudSync mounts then). An existing account on a new
  // device is not a newcomer: if they were sent to the story, give them their home page back.
  const user = useAuthStore((s) => s.user);
  useEffect(() => {
    if (!user || !landedOnStory.current) return;
    landedOnStory.current = false;
    if (window.location.pathname === STORY_PATH) {
      window.history.replaceState(null, "", "/");
      syncRoute(HOME);
    }
  }, [user, syncRoute]);

  // Afterwards the URL stays the source of truth: back/forward land here. For in-app clicks
  // goTo() already updated the store before pushing, so this is a no-op. Unknown paths never get
  // here — the server answers them with a 404.
  useEffect(() => {
    if (hydrated) syncRoute(routeFromPath(pathname) ?? HOME);
  }, [hydrated, pathname, syncRoute]);

  useEffect(() => {
    if (hydrated) document.title = titleFor(route); // before that, keep the server's title
  }, [hydrated, route]);

  // Offline support + installability (production builds only, see lib/pwa.ts).
  useEffect(() => {
    registerServiceWorker();
  }, []);

  useEffect(() => {
    if (hydrated) recordVisit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") root.setAttribute("data-theme", "light");
    else if (theme === "dark") root.setAttribute("data-theme", "dark");
    else root.removeAttribute("data-theme");
  }, [theme]);

  // Launch animation, once per app launch. It stays in the same place in the tree from the
  // loading state to the loaded app, so it isn't restarted when `hydrated` flips.
  const splashLayer = (
    <AnimatePresence>
      {splash && <SplashScreen key="splash" ready={hydrated} onDone={endSplash} />}
    </AnimatePresence>
  );

  if (!hydrated) {
    return (
      <>
        {!splash && (
          <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--bg)" }}>
            <Mascot mood="idle" size={72} interactive={false} />
          </div>
        )}
        {splashLayer}
      </>
    );
  }

  const key = route.view === "chapter" ? `chapter:${route.chapterId}` : route.view;
  // « L'histoire de Kya » is full screen: no sidebar, no menu, nothing but Kya and her story.
  const story = STORY_VIEWS.includes(route.view as View);

  return (
    <>
      {/* Column on phones (Sidebar's top bar above the page), row from md up (sidebar beside it).
          A plain row here turned the mobile top bar into a full-height column eating ~30% of the screen. */}
      {/* (`isolate`: the Brazzaville sketch, behind everything, stays above the page's background) */}
      <div className="isolate flex flex-col md:flex-row min-h-screen">
        {/* now and then, a pencil sketch of Brazzaville draws itself behind the page (one page in two) */}
        {!story && !splash && <SketchCameo key={key} reduced={reducedMotion} className="fixed inset-0 -z-10" />}
        {/* now and then, Mishka (Kya's creator) comes by */}
        {MISHKA_READY && !story && !splash && !whatsNewOpen && <MishkaCameo reduced={reducedMotion} />}
        {story ? (
          !splash &&
          <Suspense fallback={<ViewLoading />}>{(route.view === "complexite" ? (
            <PseudoVoyage />
          ) : route.view === "complexite-python" ? (
            <PythonVoyage />
          ) : (
            <KyaStoryPage />
          ))}</Suspense>
        ) : (
        <>
        <Sidebar />
        <main className="flex-1 min-w-0 px-5 md:px-10 pt-10 md:pt-14 pb-24 max-w-[860px] mx-auto w-full">
          {/* The page itself waits for the launch animation, so its own entrance animation (the
              home page's waving mascot…) plays in view rather than behind the splash. */}
          {!splash && <BackButton />}
          {!splash && (
            <AnimatePresence mode="wait">
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.22 }}
              >
                <Suspense fallback={<ViewLoading />}>
                {route.view === "home" && <HomePage />}
                {route.view === "chapter" && <ChapterPage chapterId={route.chapterId} />}
                {route.view === "carte" && <JourneyMapPage />}
                {route.view === "glossaire" && <GlossaryPage />}
                {route.view === "stats" && <StatsPage />}
                {route.view === "sandbox" && <SandboxPage />}
                {route.view === "certificat" && <CertificatePage />}
                {route.view === "badges" && <BadgesPage />}
                {route.view === "reglages" && <SettingsPage />}
                {route.view === "atelier" && <AtelierPage />}
                </Suspense>
              </motion.div>
            </AnimatePresence>
          )}
        </main>
        </>
        )}
        {/* the story asks for the name itself */}
        {!story && !needsProfile && !signedInOrChecking && <WelcomeKya />}
        {!story && <ProfileOnboarding />}
        <NotificationCenter />
        <ChapterTravelOverlay />
        <CloudSync />
        {!story && <InstallBanner />}
        <UpdatePrompt />
        {!story && !splash && <WhatsNew />}
      </div>
      {splashLayer}
    </>
  );
}
