// Tells open pages that a game changed. They then fetch their own filtered view.
type Listener = () => void;
const store = globalThis as unknown as { __live?: Map<string, Set<Listener>> };
const channels: Map<string, Set<Listener>> = (store.__live ??= new Map());

export function subscribe(gameId: string, fn: Listener) {
  const set = channels.get(gameId) ?? new Set<Listener>();
  channels.set(gameId, set.add(fn));
  return () => {
    set.delete(fn);
    if (!set.size) channels.delete(gameId);
  };
}

export function publish(gameId: string) {
  channels.get(gameId)?.forEach((fn) => fn());
}
