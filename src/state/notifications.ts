/** Centre de notifications local PAYZIK (conservé entre les rechargements). */
import { useCallback, useState } from "react";

export type AppNotification = {
  id: string;
  text: string;
  at: string;
  read: boolean;
};

function keyFor(userId: string) {
  return `payzik.${userId || "anon"}.notifications`;
}

function load(userId: string): AppNotification[] {
  try {
    const raw = localStorage.getItem(keyFor(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((n): n is AppNotification =>
        !!n &&
        typeof n === "object" &&
        typeof (n as AppNotification).id === "string" &&
        typeof (n as AppNotification).text === "string",
      )
      .slice(0, 50);
  } catch {
    return [];
  }
}

export function useNotifications(userId: string) {
  const [items, setItems] = useState<AppNotification[]>(() => load(userId));

  const persist = useCallback(
    (next: AppNotification[]) => {
      setItems(next);
      try {
        localStorage.setItem(keyFor(userId), JSON.stringify(next.slice(0, 50)));
      } catch {
        /* stockage indisponible : conservation en mémoire */
      }
    },
    [userId],
  );

  const push = useCallback(
    (text: string) => {
      const item: AppNotification = {
        id: `n-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        text,
        at: new Date().toISOString(),
        read: false,
      };
      persist([item, ...load(userId)].slice(0, 50));
    },
    [persist, userId],
  );

  const markAllRead = useCallback(() => {
    persist(load(userId).map((n) => ({ ...n, read: true })));
  }, [persist, userId]);

  const clear = useCallback(() => persist([]), [persist]);

  return {
    items,
    unread: items.filter((n) => !n.read).length,
    push,
    markAllRead,
    clear,
  };
}
