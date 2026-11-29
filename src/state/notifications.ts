/** Centre de notifications PAYZIK — PostgreSQL + Realtime.
 *  Les notifications sont partagées entre tous les appareils du même compte.
 *  Le localStorage n'est plus une source de vérité : il sert uniquement de
 *  repli temporaire si l'insert serveur échoue (ex. migration SQL non appliquée). */
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "../services/auth";

export type AppNotification = {
  id: string;
  text: string;
  at: string;
  read: boolean;
};

type Row = {
  id: string;
  user_id: string;
  kind: string;
  text: string;
  read: boolean;
  created_at: string;
};

const mapRow = (r: Row): AppNotification => ({
  id: r.id,
  text: r.text,
  at: r.created_at,
  read: r.read,
});

const tempId = () => `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function useNotifications(userId: string) {
  const sb = getSupabaseClient();
  const [items, setItems] = useState<AppNotification[]>([]);
  const userRef = useRef(userId);
  userRef.current = userId;

  const mergeLoaded = useCallback((rows: Row[]) => {
    setItems((prev) => {
      const byId = new Map(prev.map((n) => [n.id, n]));
      for (const row of rows) byId.set(row.id, mapRow(row));
      return [...byId.values()]
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
        .slice(0, 50);
    });
  }, []);

  const applyInsert = useCallback((row: Row) => {
    const mapped = mapRow(row);
    setItems((prev) => {
      // Remplace l'éventuelle entrée optimiste créée par ce même appareil.
      const withoutTemp = prev.filter(
        (n) => !(n.id.startsWith("tmp-") && n.text === mapped.text),
      );
      if (withoutTemp.some((n) => n.id === mapped.id)) return withoutTemp;
      return [mapped, ...withoutTemp].slice(0, 50);
    });
  }, []);

  useEffect(() => {
    if (!sb || !userId) {
      setItems([]);
      return;
    }

    let active = true;

    void sb
      .from("notifications")
      .select("id,user_id,kind,text,read,created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50)
      .then(({ data }) => {
        if (active && data) mergeLoaded(data as Row[]);
      });

    const filter = `user_id=eq.${userId}`;
    const channel = sb
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter },
        (payload) => applyInsert(payload.new as Row),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "notifications", filter },
        (payload) => {
          const row = payload.new as Row;
          setItems((prev) => prev.map((n) => (n.id === row.id ? mapRow(row) : n)));
        },
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "notifications", filter },
        (payload) => {
          const old = payload.old as { id?: string };
          if (old?.id) setItems((prev) => prev.filter((n) => n.id !== old.id));
        },
      )
      .subscribe();

    return () => {
      active = false;
      void sb.removeChannel(channel);
    };
  }, [sb, userId, mergeLoaded, applyInsert]);

  const push = useCallback(
    (text: string) => {
      const clean = String(text || "").trim();
      if (!clean) return;

      if (!sb || !userRef.current) {
        setItems((prev) =>
          [{ id: tempId(), text: clean, at: new Date().toISOString(), read: false }, ...prev].slice(
            0,
            50,
          ),
        );
        return;
      }

      const localId = tempId();
      setItems((prev) =>
        [{ id: localId, text: clean, at: new Date().toISOString(), read: false }, ...prev].slice(
          0,
          50,
        ),
      );

      void sb
        .from("notifications")
        .insert({ user_id: userRef.current, kind: "info", text: clean })
        .select("id,user_id,kind,text,read,created_at")
        .single()
        .then(({ data }) => {
          if (data) applyInsert(data as Row);
        });
    },
    [sb, applyInsert],
  );

  const markAllRead = useCallback(() => {
    const uid = userRef.current;
    const serverIds = items
      .filter((n) => !n.id.startsWith("tmp-") && !n.read)
      .map((n) => n.id);

    setItems((prev) => prev.map((n) => ({ ...n, read: true })));

    if (sb && uid && serverIds.length > 0) {
      void sb
        .from("notifications")
        .update({ read: true })
        .eq("user_id", uid)
        .in("id", serverIds)
        .then(({ error }) => {
          if (error) {
            // On restaure l'état non lu serveur si la mise à jour a échoué.
            void sb
              .from("notifications")
              .select("id,user_id,kind,text,read,created_at")
              .eq("user_id", uid)
              .order("created_at", { ascending: false })
              .limit(50)
              .then(({ data }) => {
                if (data) mergeLoaded(data as Row[]);
              });
          }
        });
    }
  }, [sb, items, mergeLoaded]);

  const clear = useCallback(() => {
    const uid = userRef.current;
    setItems([]);
    if (sb && uid) void sb.from("notifications").delete().eq("user_id", uid);
  }, [sb]);

  return {
    items,
    unread: items.filter((n) => !n.read).length,
    push,
    markAllRead,
    clear,
  };
}
