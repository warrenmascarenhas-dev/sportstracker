"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeGame, type GameEvent } from "@/sports/hockey/stats";
import type { GameView, Op } from "../types";
import { allQueued, enqueue, readView, removeQueued, saveView, updateQueued, type Queued } from "./store";

/** randomUUID only exists on secure pages, so build the id by hand elsewhere. */
export const newId = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

function withPending(events: GameEvent[], queue: Queued[]): GameEvent[] {
  let out = [...events];
  for (const { op, rejected, held } of queue) {
    if (rejected || held) continue;
    if (op.op === "add" && !out.some((e) => e.id === op.event.id)) out.push(op.event);
    if (op.op === "void") out = out.filter((e) => e.id !== op.id);
    if (op.op === "edit")
      out = out.map((e) => (e.id === op.id ? { ...e, players: op.players, strength: op.strength, needsDetails: false } : e));
  }
  return out;
}

export function useGame(gameId: string, userId: string) {
  const [view, setView] = useState<GameView | null>(null);
  const [queue, setQueue] = useState<Queued[]>([]);
  const [problem, setProblem] = useState("");
  const offset = useRef(0);
  const sending = useRef(false);
  const again = useRef(false);
  const key = `${gameId}:${userId}`;

  const reloadQueue = useCallback(async () => setQueue(await allQueued(gameId, userId)), [gameId, userId]);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/games/${gameId}/state`, { cache: "no-store" });
      if (res.status === 401) return setProblem("Sign in again to send your entries.");
      if (!res.ok) return setProblem("This game couldn't be loaded.");
      const next: GameView = await res.json();
      // Someone else signed in on this device: don't mix up their entries.
      if (next.userId !== userId) return setProblem("A different person is signed in. Reload the page.");
      offset.current = next.serverNow - Date.now();
      setProblem("");
      setView(next);
      await saveView(key, next);
    } catch {
      /* offline: keep what we have */
    }
  }, [gameId, userId, key]);

  const flush = useCallback(async () => {
    if (sending.current) { again.current = true; return; }
    sending.current = true;
    try {
      do {
        again.current = false;
        const waiting = (await allQueued(gameId, userId)).filter((i) => !i.rejected && !i.held).slice(0, 100);
        if (!waiting.length) break;
        const res = await fetch(`/api/games/${gameId}/events`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ops: waiting.map((w) => w.op) }),
        });
        if (res.status === 401) { setProblem("Sign in again to send your entries."); break; }
        if (!res.ok) break;
        const { results } = await res.json();
        // Fetch the new totals before clearing the queue so numbers don't flicker.
        await refresh();
        for (const [i, item] of waiting.entries()) {
          const r = results[i];
          if (r.status === "ok") await removeQueued(item.seq!);
          else await updateQueued({ ...item, rejected: r.status === "rejected" ? r.reason : undefined, held: r.status === "held" });
        }
        await reloadQueue();
        if (waiting.length === 100) again.current = true;
      } while (again.current);
    } catch {
      /* offline: try again later */
    } finally {
      sending.current = false;
    }
  }, [gameId, userId, refresh, reloadQueue]);

  useEffect(() => {
    let stopped = false;
    readView(key).then((saved) => { if (saved && !stopped) setView((v) => v ?? saved); });
    reloadQueue().then(flush);
    refresh();
    navigator.storage?.persist?.();
    const source = new EventSource(`/api/games/${gameId}/stream`);
    source.onmessage = () => refresh();
    source.onopen = () => { refresh(); flush(); };
    const retry = setInterval(flush, 5_000);
    const poll = setInterval(refresh, 15_000);
    const online = () => { flush(); refresh(); };
    window.addEventListener("online", online);
    return () => {
      stopped = true;
      source.close();
      clearInterval(retry);
      clearInterval(poll);
      window.removeEventListener("online", online);
    };
  }, [gameId, key, flush, refresh, reloadQueue]);

  const push = useCallback(async (op: Op) => {
    const stamped: Op = op.op === "add" ? op : { at: Math.round(Date.now() + offset.current), ...op };
    await enqueue({ gameId, userId, op: stamped });
    navigator.vibrate?.(30);
    await reloadQueue();
    flush();
  }, [gameId, userId, reloadQueue, flush]);

  const events = useMemo(() => withPending(view?.events ?? [], queue), [view, queue]);
  const goalies = useMemo(() => new Set(view?.players.filter((p) => p.position === "G").map((p) => p.id)), [view]);
  const stats = useMemo(() => computeGame(events, view?.lineup ?? null, goalies), [events, view, goalies]);

  const add = useCallback((e: Partial<GameEvent> & Pick<GameEvent, "type">, reason?: string) =>
    push({
      op: "add", reason,
      event: {
        id: newId(), side: null, strength: null, players: [], details: {}, recordedBy: userId,
        occurredAt: Math.round(Date.now() + offset.current), ...e,
      },
    }), [push, userId]);

  const dismiss = useCallback(async (seq: number) => { await removeQueued(seq); await reloadQueue(); }, [reloadQueue]);

  const waiting = queue.filter((i) => !i.rejected && !i.held).length;
  const rejected = queue.filter((i) => i.rejected || i.held);
  return { view, events, stats, add, push, waiting, rejected, dismiss, problem };
}

export type GameHook = ReturnType<typeof useGame>;
