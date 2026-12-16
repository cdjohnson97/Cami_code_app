import { create } from "zustand";
import type { Dashboard } from "@/lib/teacherDashboard";

/** Le dernier tableau de bord reçu, partagé entre l'accueil enseignant et la cloche du menu (pas persisté). */
export const useTeacherBoard = create<{ data: Dashboard | null; at: number; publish: (data: Dashboard) => void }>((set) => ({
  data: null,
  at: 0,
  publish: (data) => set({ data, at: Date.now() }),
}));
