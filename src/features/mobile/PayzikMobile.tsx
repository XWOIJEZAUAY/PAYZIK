/** PAYZIK — coquille mobile : un seul type de compte par email.
 *  100% mobile-first, largeur max 430px, palette stricte. */
import { Bell, Check, CheckCheck, Trash2 } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Ringtone } from "../../services/ai/ringtone";
import type { Profile } from "../../services/auth";
import { enablePush } from "../../services/push";
import { useNotifications, type AppNotification } from "../../state/notifications";
import type { Store as StoreType } from "../../state/store";
import type { ClientTab } from "./client";
import type { MerchantTab } from "./merchant";
import { ProfileSettings } from "./ProfileSettings";
import { Btn, Sheet } from "./ui";

const ClientSpace = lazy(() =>
  import("./client").then((m) => ({ default: m.ClientSpace })),
);
const MerchantSpace = lazy(() =>
  import("./merchant").then((m) => ({ default: m.MerchantSpace })),
);

export function PayzikMobile({
  store,
  user,
  onLogout,
  onUserUpdate,
}: {
  store: StoreType;
  user: Profile;
  onLogout: () => void;
  onUserUpdate: (u: Profile) => void;
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clientTab, setClientTab] = useState<ClientTab>("home");
  const [merchantTab, setMerchantTab] = useState<MerchantTab>("home");
  const [shopRevision, setShopRevision] = useState(0);
  const [toast, setToast] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const toastTimer = useRef<number | null>(null);
  const ringRef = useRef<Ringtone | null>(null);
  const notes = useNotifications(user.id);

  const notify = (msg: string) => {
    notes.push(msg);
    if (!ringRef.current) ringRef.current = new Ringtone();
    try {
      ringRef.current.notification();
    } catch {
      /* audio indisponible : la notification reste visible */
    }
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 3500);
  };

  const openNotifications = () => {
    // Geste utilisateur : on peut demander l'autorisation Web Push ici.
    void enablePush(user.id);
    notes.markAllRead();
    setNotificationsOpen(true);
  };

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      ringRef.current?.dispose();
    },
    [],
  );

  return (
    <div className="flex min-h-[100dvh] w-full justify-center bg-[#E9DDF2]">
      <div className="relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-[#FDF9FE] shadow-xl">
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
              Chargement…
            </div>
          }
        >
          {user.role === "merchant" ? (
            <MerchantSpace
              store={store}
              tab={merchantTab}
              setTab={setMerchantTab}
              onProfile={() => setSettingsOpen(true)}
              onLogout={onLogout}
              notify={notify}
              user={user}
              shopRevision={shopRevision}
              notificationCount={notes.unread}
              onOpenNotifications={openNotifications}
            />
          ) : (
            <ClientSpace
              user={user}
              tab={clientTab}
              setTab={setClientTab}
              onProfile={() => setSettingsOpen(true)}
              notify={notify}
              notificationCount={notes.unread}
              onOpenNotifications={openNotifications}
            />
          )}
        </Suspense>

        {settingsOpen && (
          <div className="absolute inset-0 z-50">
            <ProfileSettings
              user={user}
              onClose={() => setSettingsOpen(false)}
              onUpdated={onUserUpdate}
              onShopUpdated={() => setShopRevision((n) => n + 1)}
              onLogout={onLogout}
              notify={notify}
            />
          </div>
        )}

        <NotificationsSheet
          open={notificationsOpen}
          items={notes.items}
          onClose={() => setNotificationsOpen(false)}
          onClear={notes.clear}
        />

        {toast && (
          <div className="pointer-events-none absolute left-1/2 top-[calc(env(safe-area-inset-top)+64px)] z-[60] w-[calc(100%-32px)] -translate-x-1/2">
            <div className="animate-toast-in flex items-center gap-2 rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 text-[12px] font-semibold text-[#065F46] shadow-lg">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#059669] text-white">
                <Check size={12} />
              </span>
              <span className="min-w-0 flex-1">{toast}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NotificationsSheet({
  open,
  items,
  onClose,
  onClear,
}: {
  open: boolean;
  items: AppNotification[];
  onClose: () => void;
  onClear: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Notifications">
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#059669]">
            <Bell size={22} />
          </span>
          <p className="text-[12px] font-bold text-[#21152C]">Aucune notification</p>
          <p className="text-[10.5px] text-[#81748A]">
            Les paiements, crédits et commandes apparaîtront ici.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-1.5">
            {items.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-2.5 ${
                  n.read ? "border-[#E9DDF2] bg-white" : "border-[#A7F3D0] bg-[#ECFDF5]"
                }`}
              >
                <p className="text-[11.5px] font-semibold text-[#21152C]">{n.text}</p>
                <p className="mt-0.5 text-[9.5px] text-[#81748A]">
                  {new Date(n.at).toLocaleString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Btn variant="soft" onClick={onClose}>
              <CheckCheck size={14} /> Fermer
            </Btn>
            <Btn variant="soft" onClick={onClear}>
              <Trash2 size={14} /> Effacer
            </Btn>
          </div>
          <p className="mt-3 text-center text-[9.5px] leading-relaxed text-[#81748A]">
            Enregistrées sur ton compte PAYZIK : elles apparaissent sur tous tes appareils, même
            lorsque l'application est fermée si tu autorises les alertes.
          </p>
        </>
      )}
    </Sheet>
  );
}
