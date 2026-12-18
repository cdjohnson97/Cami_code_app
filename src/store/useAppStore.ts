"use client";

import { chapterOfExercise, withLastPlace } from "@/lib/resume";
import { espaceAfterPro } from "@/lib/landing";
import { withPaste } from "@/lib/pasteQuota";
import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { AppState, Badge } from "@/lib/types";
import { DEFAULT_LOOK, withSwatch, type KyaLook } from "@/lib/kyaLook";
import { DEFAULT_MISHKA_LOOK, type MishkaLook } from "@/lib/mishka";
import { missionPartOf, chapterJustFinished, evaluateBadges } from "@/lib/progress";
import { HOME, pathFor, routeForTarget, sameRoute, type Route } from "@/lib/routes";

const STORAGE_KEY = "cami_state_v1";

type Store = AppState & {
  route: Route;
  hydrated: boolean;
  lastEarnedBadges: Badge[];
  lastChapterCelebration: { chapterId: string; token: number } | null;
  travelAnimation: { fromChapterId: string | null; toChapterId: string; token: number } | null;
  // Desktop sidebar collapse toggle. Local device preference — persisted to localStorage like
  // the rest of AppState, but deliberately NOT part of AppState/SYNCED_KEYS: it's a UI layout
  // preference, not progress data, so it has no business following the account across devices.
  sidebarCollapsed: boolean;
  /** « L'histoire de Kya » has been opened on this device (see lib/landing.ts). Device-only, like
   *  sidebarCollapsed, and cleared on sign-out so the next learner on a shared computer gets it. */
  kyaStorySeen: boolean;
  markKyaStorySeen: () => void;
  /** A paste into an exercise (pasteTimes, in AppState, follows the account: 5 per 24 h). */
  recordPasteTime: (now: number) => void;

  /** Navigate: pushes the page's URL, then shows it. `target` = "home", a view name, or a chapter id. */
  goTo: (target: string) => void;
  /** Shows `route` (no-op if already shown). Called by goTo and, for back/forward, by AppShell. */
  syncRoute: (route: Route) => void;
  setName: (name: string | null) => void;
  setGender: (gender: AppState["gender"]) => void;
  markNameAsked: () => void;
  saveProfile: (p: { name: string | null; lastName: string | null; country: string | null }) => void;
  saveCode: (exerciseId: string, code: string) => void;
  registerAttempt: (exerciseId: string) => number;
  recordFailedAttempt: (exerciseId: string) => void;
  recordUsedSolution: (exerciseId: string) => void;
  recordUsedPaste: (exerciseId: string) => void;
  clearUsedPaste: (exerciseId: string) => void;
  retryExercise: (exerciseId: string, starterCode: string) => void;
  completeExercise: (exerciseId: string, chapterId: string) => void;
  /** Un exercice de KyaCode Pro : ni badge, ni chapitre terminé du parcours. */
  completePro: (exerciseId: string) => void;
  setEspace: (espace: "eleve" | "pro") => void;
  clearLastEarnedBadges: () => void;
  clearTravelAnimation: () => void;
  markStorySeen: (chapterId: string) => void;
  setTheme: (theme: AppState["theme"]) => void;
  setSoundOn: (v: boolean) => void;
  setKyaLook: (look: KyaLook) => void;
  addKyaSwatch: (hex: string) => void;
  removeKyaSwatch: (hex: string) => void;
  setMishkaOn: (v: boolean) => void;
  setRappelHeure: (h: number | null) => void;
  setMishkaLook: (look: MishkaLook) => void;
  setSandboxCode: (lang: string, code: string) => void;
  setSandboxLang: (lang: AppState["sandboxLang"]) => void;
  recordVisit: () => void;
  resetProgress: () => void;
  setHydrated: () => void;
  setCompletionDate: (iso: string) => void;
  setClassId: (classId: string | null) => void;
  hydrateFromRemote: (data: Partial<AppState>) => void;
  toggleSidebar: () => void;
};

const initialAppState: AppState = {
  name: null,
  gender: null,
  nameAsked: false,
  completed: {},
  code: {},
  passAttempts: {},
  failedAttempts: {},
  completedAt: {},
  usedSolution: {},
  usedPaste: {},
  pasteTimes: [],
  lastPlace: null,
  earnedBadges: {},
  streak: 0,
  bestStreak: 0,
  lastVisitDay: null,
  storySeen: {},
  theme: "auto",
  sandboxCode: {},
  sandboxLang: "pseudo",
  soundOn: true,
  kyaLook: DEFAULT_LOOK,
  kyaSwatches: [],
  mishkaOn: true,
  rappelHeure: 18,
  mishkaLook: DEFAULT_MISHKA_LOOK,
  completionDate: null,
  classId: null,
  lastName: null,
  country: null,
  profileDone: false,
  espace: null,
};

const attemptsThisSession: Record<string, number> = {};

export const useAppStore = create<Store>()(
  persist(
    (set, get) => ({
      ...initialAppState,
      route: HOME,
      hydrated: false,
      lastEarnedBadges: [],
      lastChapterCelebration: null,
      travelAnimation: null,
      sidebarCollapsed: false,
      kyaStorySeen: false,

      setHydrated: () => set({ hydrated: true }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      markKyaStorySeen: () => set((s) => (s.kyaStorySeen ? {} : { kyaStorySeen: true })),
      recordPasteTime: (now) => set((s) => ({ pasteTimes: withPaste(s.pasteTimes ?? [], now) })),

      goTo: (target) => {
        const route = routeForTarget(target);
        // Native pushState is integrated with the Next.js router (usePathname follows it) and
        // costs no server round-trip — the page is already here, only the URL changes.
        const path = pathFor(route);
        if (typeof window !== "undefined" && window.location.pathname !== path) window.history.pushState(null, "", path);
        get().syncRoute(route);
      },
      syncRoute: (route) => {
        const prev = get().route;
        if (sameRoute(prev, route)) return;
        const fromChapterId = prev.view === "chapter" ? prev.chapterId : null;
        set({
          route,
          ...(route.view === "chapter" ? { lastPlace: withLastPlace(get().lastPlace, route.chapterId, null, Date.now()) } : {}),
          travelAnimation: route.view === "chapter" && fromChapterId && fromChapterId !== route.chapterId
            ? { fromChapterId, toChapterId: route.chapterId, token: Date.now() }
            : get().travelAnimation,
        });
        if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      },
      clearTravelAnimation: () => set({ travelAnimation: null }),

      setName: (name) => set({ name, nameAsked: true }),
      setGender: (gender) => set({ gender }),
      markNameAsked: () => set({ nameAsked: true }),
      saveProfile: ({ name, lastName, country }) => set({ name, lastName, country, nameAsked: true, profileDone: true }),

      saveCode: (exerciseId, code) =>
        set((s) => {
          const chapterId = chapterOfExercise(exerciseId);
          return { code: { ...s.code, [exerciseId]: code }, ...(chapterId ? { lastPlace: withLastPlace(s.lastPlace, chapterId, exerciseId, Date.now()) } : {}) };
        }),

      registerAttempt: (exerciseId) => {
        attemptsThisSession[exerciseId] = (attemptsThisSession[exerciseId] || 0) + 1;
        return attemptsThisSession[exerciseId];
      },

      recordFailedAttempt: (exerciseId) =>
        set((s) => ({
          failedAttempts: {
            ...s.failedAttempts,
            [exerciseId]: (s.failedAttempts[exerciseId] || 0) + 1,
          },
        })),

      recordUsedSolution: (exerciseId) =>
        set((s) => ({
          usedSolution: {
            ...s.usedSolution,
            [exerciseId]: true,
          },
        })),

      recordUsedPaste: (exerciseId) =>
        set((s) => ({
          usedPaste: {
            ...s.usedPaste,
            [exerciseId]: true,
          },
        })),

      clearUsedPaste: (exerciseId) =>
        set((s) => {
          const next = { ...s.usedPaste };
          delete next[exerciseId];
          return { usedPaste: next };
        }),

      retryExercise: (exerciseId, starterCode) =>
        set((s) => {
          const nextCompleted = { ...s.completed };
          delete nextCompleted[exerciseId];
          const nextUsedSolution = { ...s.usedSolution };
          delete nextUsedSolution[exerciseId];
          const nextUsedPaste = { ...s.usedPaste };
          delete nextUsedPaste[exerciseId];
          const nextPassAttempts = { ...s.passAttempts };
          delete nextPassAttempts[exerciseId];
          const nextFailedAttempts = { ...s.failedAttempts };
          delete nextFailedAttempts[exerciseId];
          const nextCompletedAt = { ...s.completedAt };
          delete nextCompletedAt[exerciseId];
          delete attemptsThisSession[exerciseId];

          return {
            completed: nextCompleted,
            usedSolution: nextUsedSolution,
            usedPaste: nextUsedPaste,
            passAttempts: nextPassAttempts,
            failedAttempts: nextFailedAttempts,
            completedAt: nextCompletedAt,
            code: { ...s.code, [exerciseId]: starterCode },
          };
        }),

      completeExercise: (exerciseId, chapterId) => {
        const before = get().completed;
        const already = before[exerciseId];
        const failuresBeforePass = Math.max(0, (attemptsThisSession[exerciseId] || 1) - 1);
        set((s) => ({
          completed: { ...s.completed, [exerciseId]: true },
          // (une mission Git n'a pas d'essais comptés : elle ne vaut pas « du premier coup »)
          passAttempts: already || missionPartOf(chapterId) ? s.passAttempts : { ...s.passAttempts, [exerciseId]: failuresBeforePass },
          completedAt: already ? s.completedAt : { ...s.completedAt, [exerciseId]: Date.now() },
        }));
        if (already) return;
        const s = get();
        const newly = evaluateBadges(
          { completed: s.completed, passAttempts: s.passAttempts, streak: s.streak, usedSolution: s.usedSolution, usedPaste: s.usedPaste },
          s.earnedBadges
        );
        if (newly.length) {
          set((st) => ({
            earnedBadges: { ...st.earnedBadges, ...Object.fromEntries(newly.map((b) => [b.id, true])) },
            lastEarnedBadges: [...st.lastEarnedBadges, ...newly],
          }));
        }
        // Only when this exercise finishes the chapter: solving one exercise among several must
        // not show "Chapitre terminé" + confetti (the exercise's own feedback and Kya's "Bravo"
        // are enough). The end-of-part and end-of-journey modals hang off the same event.
        if (chapterJustFinished(chapterId, before, s.completed)) {
          set({ lastChapterCelebration: { chapterId, token: Date.now() } });
        }
      },
      completePro: (exerciseId) =>
        set((s) => (s.completed[exerciseId] ? {} : { espace: espaceAfterPro(s), completed: { ...s.completed, [exerciseId]: true }, completedAt: { ...s.completedAt, [exerciseId]: Date.now() } })),
      setEspace: (espace) => set({ espace }),
      clearLastEarnedBadges: () => set({ lastEarnedBadges: [] }),

      markStorySeen: (chapterId) => set((s) => ({ storySeen: { ...s.storySeen, [chapterId]: true } })),

      setTheme: (theme) => set({ theme }),
      setSoundOn: (v) => set({ soundOn: v }),
      setKyaLook: (look) => set({ kyaLook: look }),
      setMishkaOn: (v) => set({ mishkaOn: v }),
      setRappelHeure: (rappelHeure) => set({ rappelHeure }),
      setMishkaLook: (look) => set({ mishkaLook: look }),
      addKyaSwatch: (hex) => set((s) => ({ kyaSwatches: withSwatch(s.kyaSwatches ?? [], hex) })),
      removeKyaSwatch: (hex) => set((s) => ({ kyaSwatches: (s.kyaSwatches ?? []).filter((c) => c.toUpperCase() !== hex.toUpperCase()) })),

      setSandboxCode: (lang, code) => set((s) => ({ sandboxCode: { ...s.sandboxCode, [lang]: code } })),
      setSandboxLang: (lang) => set({ sandboxLang: lang }),

      recordVisit: () => {
        const today = new Date().toISOString().slice(0, 10);
        const s = get();
        if (s.lastVisitDay === today) return;
        const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
        const nextStreak = s.lastVisitDay === yesterday ? s.streak + 1 : 1;
        set({
          lastVisitDay: today,
          streak: nextStreak,
          bestStreak: Math.max(s.bestStreak, nextStreak),
        });
      },

      resetProgress: () => {
        set({ ...initialAppState, kyaStorySeen: false });
        get().goTo("home");
      },
      setCompletionDate: (iso) => set((s) => (s.completionDate ? {} : { completionDate: iso })),
  setClassId: (classId: string | null) => set({ classId }),

      // Called once after sign-in, with whatever this account already had saved in MongoDB —
      // replaces the relevant slice of local state so this device picks up where the account
      // left off (e.g. progress made on a different computer).
      hydrateFromRemote: (data) => set((s) => ({ ...s, ...initialAppState, ...data })),
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (s) => {
        const { route, hydrated, lastEarnedBadges, lastChapterCelebration, travelAnimation, ...persisted } = s;
        void route; void hydrated; void lastEarnedBadges; void lastChapterCelebration; void travelAnimation;
        return persisted;
      },
    }
  )
);
