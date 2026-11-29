import { AlertCircle, Loader2, ScanLine, Wallet } from "lucide-react";
import jsQR from "jsqr";
import { useCallback, useEffect, useRef, useState } from "react";
import { parseCardQr, PIN_THRESHOLD } from "../../lib/wallet";
import { findCardByCode } from "../../services/backend/payzikCards";
import type { WalletCard } from "../../types";
import { fmtDh } from "../../lib/format";
import { Btn, Sheet } from "./ui";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = { detect: (src: CanvasImageSource) => Promise<DetectedBarcode[]> };
type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => BarcodeDetectorLike;

const getCtor = (): BarcodeDetectorCtor | null =>
  (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector ?? null;

/** Scan du QR / code-barres d'une carte PAYZIK avant tout paiement par carte.
 *  La carte est vérifiée dans la base ; une carte inconnue est refusée. */
export function CardScanSheet({
  open,
  cards,
  totalDh,
  cloud = false,
  onClose,
  onValid,
}: {
  open: boolean;
  cards: WalletCard[];
  totalDh: number;
  cloud?: boolean;
  onClose: () => void;
  onValid: (card: WalletCard) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState("");
  const [error, setError] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [card, setCard] = useState<WalletCard | null>(null);
  const [balanceKnown, setBalanceKnown] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState("");

  const findCard = useCallback(
    async (raw: string): Promise<{ card: WalletCard; balanceKnown: boolean } | null> => {
      const parsed = parseCardQr(raw);
      if (parsed.cardId) {
        if (cloud && parsed.code) {
          const res = await findCardByCode(parsed.code);
          if (res.ok) {
            return {
              card: {
                id: res.data.id || parsed.cardId,
                code: res.data.code || parsed.code,
                name: res.data.owner_name || res.data.name || "Carte PAYZIK",
                ownerId: res.data.owner_id || parsed.ownerId,
                balanceDh: res.data.balance_dh,
                createdAt: new Date().toISOString(),
              },
              balanceKnown: true,
            };
          }
        }
        return {
          card: {
            id: parsed.cardId,
            code: parsed.code ?? parsed.cardId,
            name: parsed.ownerName || "Carte PAYZIK",
            ownerId: parsed.ownerId,
            balanceDh: totalDh,
            createdAt: new Date().toISOString(),
          },
          balanceKnown: false,
        };
      }
      const code = parsed.code ?? "";
      const local = cards.find((c) => c.code.toUpperCase() === code.toUpperCase());
      if (local) return { card: local, balanceKnown: true };
      if (cloud && code) {
        const res = await findCardByCode(code);
        if (res.ok) {
          return {
            card: {
              id: res.data.id,
              code: res.data.code,
              name: res.data.owner_name || res.data.name || "Carte PAYZIK",
              ownerId: res.data.owner_id,
              balanceDh: res.data.balance_dh,
              createdAt: new Date().toISOString(),
            },
            balanceKnown: true,
          };
        }
      }
      return null;
    },
    [cards, cloud, totalDh],
  );

  const acceptRef = useRef<(raw: string) => void>(() => {});
  acceptRef.current = (raw: string) => {
    if (!raw.trim()) return;
    void (async () => {
      setBusy(true);
      setError("");
      try {
        const found = await findCard(raw);
        if (!found) {
          setCard(null);
          setError(
            "Cette carte n'est pas valide — présente un QR PAYZIK à jour ou saisis le code imprimé.",
          );
          return;
        }
        stop();
        setCard(found.card);
        setBalanceKnown(found.balanceKnown);
        setPin("");
      } finally {
        setBusy(false);
      }
    })();
  };

  const stop = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stop();
      return;
    }
    setManual("");
    setError("");
    setCard(null);
    setBalanceKnown(true);
    setPin("");
    let alive = true;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, facingMode: "environment" },
          audio: false,
        });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setCameraOn(true);
        const Ctor = getCtor();
        const detector = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        const loop = async () => {
          if (!alive || !videoRef.current) return;
          const v = videoRef.current;
          if (v.readyState >= 2 && v.videoWidth > 0 && ctx) {
            canvas.width = v.videoWidth;
            canvas.height = v.videoHeight;
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            let code: string | null = null;
            if (detector) {
              try {
                const found = await detector.detect(v);
                if (found.length && found[0].rawValue) code = found[0].rawValue.trim();
              } catch {
                /* image pas encore prête */
              }
            } else {
              const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const res = jsQR(image.data, image.width, image.height);
              if (res?.data) code = res.data.trim();
            }
            if (code) {
              acceptRef.current(code);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      } catch {
        if (alive)
          setError("Caméra indisponible — saisis le code imprimé sur la carte.");
      }
    })();

    return () => {
      alive = false;
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, attempt, stop]);

  if (!open) return null;

  const needPin = !!card?.pin && totalDh >= PIN_THRESHOLD;
  const enough = !balanceKnown || (!!card && card.balanceDh >= totalDh);
  const canPay = !!card && enough && !busy && (!needPin || pin === card.pin);

  return (
    <Sheet open onClose={onClose} title="Paiement par carte PAYZIK">
      <p className="text-[11.5px] leading-relaxed text-[#81748A]">
        Scan le QR / code-barres de la carte du client. Le solde est vérifié dans la base avant
        débit — une carte inconnue est refusée.
      </p>

      {!card && (
        <>
          <div className="relative mt-3 aspect-[4/3] w-full overflow-hidden rounded-xl bg-[#21152C]">
            <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
            <div className="pointer-events-none absolute inset-x-10 inset-y-6 rounded-lg border-2 border-[#E91E83]" />
            <div className="absolute inset-x-0 bottom-2 flex justify-center">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[10px] font-bold text-[#21152C]">
                {cameraOn ? (
                  <>
                    <ScanLine size={12} className="text-[#E91E83]" /> Vise la carte…
                  </>
                ) : (
                  <>
                    <Loader2 size={12} className="animate-spin text-[#E91E83]" /> Caméra…
                  </>
                )}
              </span>
            </div>
          </div>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              acceptRef.current(manual);
            }}
          >
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              placeholder="Code carte (PZK-XXXX-XXXX)"
              className="h-10 min-w-0 flex-1 rounded-lg border border-[#E9DDF2] bg-[#FDF9FE] px-3 font-mono text-[11px] outline-none focus:border-[#E91E83]"
            />
            <Btn type="submit" variant="dark" disabled={!manual.trim()}>
              <ScanLine size={14} /> Vérifier
            </Btn>
          </form>
        </>
      )}

      {card && (
        <div className="animate-popIn mt-3 rounded-xl border border-[#E9DDF2] bg-[#FDF9FE] p-3">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-[#E91E83] shadow-sm">
              <Wallet size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[12.5px] font-bold text-[#21152C]">{card.name}</p>
              <p className="truncate font-mono text-[10px] text-[#81748A]">{card.code}</p>
            </div>
          </div>
          <div className="mt-2 flex items-end justify-between border-t border-[#E9DDF2] pt-2">
            <span className="text-[11px] text-[#81748A]">Solde disponible</span>
            <span className="font-mono text-[17px] font-bold text-[#059669]">
              {balanceKnown ? fmtDh(card.balanceDh) : "Contrôle en base au paiement"}
            </span>
          </div>
          <div className="flex items-end justify-between">
            <span className="text-[11px] text-[#81748A]">Montant à payer</span>
            <span className="font-mono text-[13px] font-bold text-[#21152C]">{fmtDh(totalDh)}</span>
          </div>
          {needPin && (
            <input
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              inputMode="numeric"
              placeholder="Code PIN (4 chiffres)"
              className="mt-2 h-10 w-full rounded-lg border border-[#E9DDF2] bg-white px-3 text-center font-mono text-[13px] tracking-widest outline-none focus:border-[#E91E83]"
            />
          )}
        </div>
      )}

      {error && (
        <p className="animate-popIn mt-3 flex items-start gap-2 rounded-lg bg-[#FCEAF4] px-3 py-2 text-[11px] font-semibold text-[#DC2626]">
          <AlertCircle size={14} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Btn
          variant="soft"
          onClick={() => {
            if (!card) onClose();
            else {
              setCard(null);
              setBalanceKnown(true);
              setError("");
              setPin("");
              setManual("");
              setAttempt((n) => n + 1);
            }
          }}
        >
          {card ? "Scanner une autre" : "Annuler"}
        </Btn>
        <Btn variant="green" disabled={!canPay} onClick={() => onValid(card!)}>
          <Wallet size={14} /> Payer {fmtDh(totalDh)}
        </Btn>
      </div>
    </Sheet>
  );
}
