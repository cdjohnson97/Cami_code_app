import { randomUUID } from "node:crypto";
import { ObjectId } from "mongodb";
import type { ChatEvent } from "@/lib/chatLive";
import * as here from "@/lib/realtime";
import { collections } from "./mongo";

// Le direct entre plusieurs serveurs (2026-12-23). La mémoire (`lib/realtime.ts`) ne connaît que les lecteurs de CE serveur : le
// site local et le site en ligne sur la même base, ou deux serveurs en ligne, ne s'entendaient pas. Chaque événement est aussi
// déposé dans `chat_events` ; tant que quelqu'un a une discussion ouverte ici, on y lit chaque seconde ce que les autres ont
// déposé (une petite requête par serveur, quel que soit le nombre d'élèves). Effacé après une minute.
// Toutes les dates sont celles de la base ($currentDate, $$NOW) : les horloges des serveurs peuvent différer.

const EVERY_MS = 1000;
const WINDOW_MS = 15_000; // ce qu'on relit à chaque fois ; les doublons sont écartés par leur id
const GAP_MS = 10_000; // au-delà sans lecture réussie, on a pu manquer quelque chose : chacun relit sa liste
const KEEP_MS = 60_000;

type State = { id: string; running: boolean; okAt: number; cleanedAt: number; seen: Map<string, number> };
const state: State = ((globalThis as { __camiRelay?: State }).__camiRelay ??= { id: randomUUID(), running: false, okAt: 0, cleanedAt: 0, seen: new Map() });

const olderThan = (ms: number) => ({ $expr: { $lt: ["$at", { $subtract: ["$$NOW", ms] }] } });
const newerThan = (ms: number) => ({ $expr: { $gte: ["$at", { $subtract: ["$$NOW", ms] }] } });

async function clean() {
  if (Date.now() - state.cleanedAt < KEEP_MS / 2) return;
  state.cleanedAt = Date.now();
  await collections().chatEvents.deleteMany(olderThan(KEEP_MS));
}

function tell(what: { room: string; event: ChatEvent; except: string | null } | { leave: { userId: string; classId: string } }) {
  void (async () => {
    await collections().chatEvents.updateOne({ _id: new ObjectId() }, { $set: { from: state.id, ...what }, $currentDate: { at: true } }, { upsert: true });
    await clean();
  })().catch((e) => console.error("Relais de la discussion : envoi impossible", e));
}

/** Envoie à tous ceux qui ont cette discussion ouverte, sauf `except` : ici tout de suite, ailleurs dans la seconde. */
export function publish(room: string, event: ChatEvent, except?: string) {
  here.publish(room, event, except);
  tell({ room, event, except: except ?? null });
}

/** Élève retiré·e d'une classe : ses discussions de cette classe se ferment, sur tous les serveurs. */
export function disconnect(userId: string, classId: string) {
  here.disconnect(userId, classId);
  tell({ leave: { userId, classId } });
}

/** Une lecture. `deliver` false : la première, qui note seulement ce qui est déjà passé (la page va lire toute la liste). */
export async function readOthers(deliver = true) {
  const docs = await collections().chatEvents.find({ from: { $ne: state.id }, ...newerThan(WINDOW_MS) }).sort({ at: 1 }).limit(1000).toArray();
  const now = Date.now();
  for (const d of docs) {
    const id = d._id.toHexString();
    const known = state.seen.has(id);
    state.seen.set(id, now);
    if (known || !deliver) continue;
    if (d.leave) here.disconnect(d.leave.userId, d.leave.classId);
    else if (d.room && d.event) here.publish(d.room, d.event, d.except ?? undefined);
  }
  for (const [id, at] of state.seen) if (now - at > KEEP_MS) state.seen.delete(id);
  if (deliver && now - state.okAt > GAP_MS) here.broadcast({ type: "pret" });
  state.okAt = now;
}

/** À appeler avant d'ouvrir une discussion : écoute les autres serveurs tant qu'il y a quelqu'un ici. */
export async function listenOthers() {
  if (state.running) return;
  state.running = true;
  await readOthers(false).catch(() => {
    state.okAt = Date.now();
  });
  let warned = 0;
  let idle = 0;
  const next = () => {
    const t = setTimeout(async () => {
      // Deux tours sans personne avant d'arrêter : la première page est peut-être en train de s'ouvrir.
      idle = here.anyone() ? 0 : idle + 1;
      if (idle > 1) return void (state.running = false);
      try {
        await readOthers();
        await clean();
      } catch (e) {
        // Relais en panne : sans lui, une page se croirait à jour. On fait relire les listes toutes les 10 s.
        if (Date.now() - state.okAt > GAP_MS) {
          state.okAt = Date.now();
          here.broadcast({ type: "pret" });
        }
        if (Date.now() - warned > 60_000) {
          warned = Date.now();
          console.error("Relais de la discussion : lecture impossible", e);
        }
      }
      next();
    }, EVERY_MS);
    t.unref?.();
  };
  next();
}
