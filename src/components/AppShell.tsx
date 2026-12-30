"use client";

import { RappelsNatifs } from "@/components/RappelsNatifs";
import { estAppli } from "@/lib/plateforme";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useAppStore } from "@/store/useAppStore";
import { useAuthStore } from "@/store/useAuthStore";
import { cloudEnabled } from "@/lib/cloud/config";
import { DOOR_PATH, startPath } from "@/lib/landing";
import { HOME, routeFromPath, titleFor, STORY_VIEWS, type View } from "@/lib/routes";
import { Sidebar } from "./Sidebar";
import { HomePage } from "./HomePage";
import { ChapterPage } from "./ChapterPage";
import { JourneyMapPage } from "./JourneyMapPage";
import { GlossaryPage } from "./GlossaryPage";
import { StatsPage } from "./StatsPage";
import { SandboxPage } from "./SandboxPage";
import { CertificatePage } from "./CertificatePage";
import { BadgesPage } from "./BadgesPage";
import { AtelierPage } from "./AtelierPage";
import { DataPage } from "./data/DataPage";
import { GamesPage } from "./jeux/GamesPage";
import { DockerPage } from "./docker/DockerPage";
import { LinuxPage } from "./linux/LinuxPage";
import { RealLinuxPage } from "./linux/RealLinuxPage";
import { ProtectionPage } from "./protection/ProtectionPage";
import { FrontDoor } from "./FrontDoor";
import { ProPage } from "./pro/ProPage";
import { HtmlPage } from "./html/HtmlPage";
import { SqlPage } from "./sql/SqlPage";
import { GitPage } from "./git/GitPage";
import { GuidePage } from "./GuidePage";
import { SettingsPage } from "./SettingsPage";
import { KyaStoryPage, StoryPlayer } from "./kyaStory/KyaStoryPage";
import { PSEUDO_SCENES } from "./grandO/scenesPseudo";
import { PYTHON_SCENES } from "./grandO/scenesPython";
import { markVoyageSeen } from "@/lib/grandO/seen";
import { PageSkeleton } from "./PageSkeleton";
import { NotificationCenter } from "./NotificationCenter";
import { ChapterTravelOverlay } from "./ChapterTravelOverlay";
import { detectWebgl, Mascot } from "./Mascot";
import { CloudSync } from "./CloudSync";
import { LiveBeat } from "./LiveBeat";
import { TeacherNoteBubble } from "./TeacherNoteBubble";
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
  const landed = useRef(false);
  const endSplash = useCallback(() => setSplash(false), []);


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
    // `/` leads to one's own space, or to the common front door when unknown (lib/landing.ts): the
    // URL is replaced, so Back does not bounce to a page they never saw.
    Promise.resolve(useAppStore.persist.rehydrate()).finally(() => {
      if (window.location.pathname === "/") {
        landed.current = true;
        const to = startPath(useAppStore.getState());
        if (to !== "/") window.history.replaceState(null, "", to);
      }
      syncRoute(routeFromPath(window.location.pathname) ?? HOME);
      setHydrated();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The account is only read after hydration (CloudSync mounts then). On a new device it may know the
  // space better than we did: once, if they haven't moved since, take them there.
  const synced = useAuthStore((s) => s.syncStatus === "synced");
  useEffect(() => {
    if (!synced || !landed.current) return;
    landed.current = false;
    const here = window.location.pathname;
    if (here !== "/" && here !== DOOR_PATH) return;
    const role = useAuthStore.getState().role;
    const to = role === "teacher" || role === "admin" ? "/" : startPath(useAppStore.getState());
    if (to === here) return;
    window.history.replaceState(null, "", to);
    syncRoute(routeFromPath(to) ?? HOME);
  }, [synced, syncRoute]);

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
    if (!hydrated) return;
    recordVisit();
    // Une appli qui reste ouverte plusieurs jours (logiciel PC, téléphone) : revenir dessus est aussi une visite.
    const back = () => document.visibilityState === "visible" && recordVisit();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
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
        {/* Squelette seulement pendant un vrai chargement (premier affichage, connexion lente) : une fois l'appli
            là, changer de page reste instantané, sans attente. */}
        {!splash && (
          <div className="min-h-screen md:flex" style={{ background: "var(--bg)" }}>
            <div className="hidden w-[272px] shrink-0 border-r md:block" style={{ borderColor: "var(--line)" }} />
            <div className="mx-auto w-full max-w-[860px] px-5 pt-10 md:px-10 md:pt-14">
              <PageSkeleton view={pathname === "/" ? "home" : pathname.startsWith("/chapitre") ? "chapter" : "page"} />
            </div>
          </div>
        )}
        {splashLayer}
      </>
    );
  }

  const key = route.view === "chapter" ? `chapter:${route.chapterId}` : route.view;
  // « L'histoire de Kya » is full screen: no sidebar, no menu, nothing but Kya and her story.
  const story = STORY_VIEWS.includes(route.view as View);
  const appli = estAppli(); // AppShell n'est rendu que dans le navigateur (ssr:false)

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
          (route.view === "complexite" ? (
            <StoryPlayer scenes={PSEUDO_SCENES} exitTo="a-complexite" onOpen={() => markVoyageSeen("a-complexite")} />
          ) : route.view === "complexite-python" ? (
            <StoryPlayer scenes={PYTHON_SCENES} exitTo="p-complexite" onOpen={() => markVoyageSeen("p-complexite")} />
          ) : route.view === "bienvenue" ? (
            <FrontDoor />
          ) : route.view === "pro" ? (
            <ProPage page={route.partChapter} />
          ) : (
            <KyaStoryPage />
          ))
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
                {route.view === "guide" && <GuidePage />}
                {route.view === "git" && <GitPage chapterId={route.partChapter} />}
                {route.view === "sql" && <SqlPage chapterId={route.partChapter} />}
                {route.view === "html" && <HtmlPage chapterId={route.partChapter} />}
                {route.view === "data" && <DataPage chapterId={route.partChapter} />}
                {route.view === "jeux" && <GamesPage chapterId={route.partChapter} />}
                {route.view === "linux" && <LinuxPage chapterId={route.partChapter} />}
                {route.view === "vrai-linux" && <RealLinuxPage />}
                {route.view === "docker" && <DockerPage chapterId={route.partChapter} />}
                {route.view === "protection" && <ProtectionPage chapterId={route.partChapter} />}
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
        <LiveBeat />
        {/* Le site seulement : une appli (PC, Android) est déjà installée et se met à jour elle-même. */}
        {(!story || route.view === "bienvenue") && !appli && <InstallBanner />}
        {!appli && <UpdatePrompt />}
        {appli && <RappelsNatifs />}
        {!story && !splash && <TeacherNoteBubble />}
        {!story && !splash && <WhatsNew />}
      </div>
      {splashLayer}
    </>
  );
}
