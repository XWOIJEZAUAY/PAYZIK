/** Finalisation du compte Google : choix du rôle + infos réelles du commerçant. */
import { useState } from "react";
import { Store, Wallet } from "lucide-react";
import { completeGoogleSignup, type Profile } from "../../services/auth";
import { ShopLocationFields } from "../mobile/ShopLocationFields";
import {
  EMPTY_LOCATION,
  hasValidLocation,
  type ShopLocationValue,
} from "../mobile/shopLocation";
import { PlanPicker } from "./PlanPicker";

function Field({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="h-10 w-full rounded-xl border border-[#E9DDF2] bg-[#FDF9FE] px-3 text-[12px] outline-none focus:border-[#E91E83]"
    />
  );
}

export function GoogleSetup({
  user,
  onDone,
}: {
  user: Profile;
  onDone: (u: Profile) => void;
}) {
  const [role, setRole] = useState<"merchant" | "customer" | null>(null);
  const [premium, setPremium] = useState(false);
  const [name, setName] = useState(user.name === "Utilisateur" ? "" : user.name);
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [shopName, setShopName] = useState("");
  const [shopLocation, setShopLocation] = useState<ShopLocationValue>(EMPTY_LOCATION);
  const [publish, setPublish] = useState(true);
  const [shopPhone, setShopPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Une seule fiche à la fois : espace, informations, localisation, publication.
  const [step, setStep] = useState(1);
  const total = role === "merchant" ? 4 : 3;

  const next = () => {
    setError("");
    if (step === 1 && !role) {
      setError("Choisis ton espace.");
      return;
    }
    if (step === 2) {
      if (!name.trim() || !phone.trim()) {
        setError("Nom et téléphone requis.");
        return;
      }
      if (role === "merchant" && !shopName.trim()) {
        setError("Nom de la boutique requis.");
        return;
      }
    }
    if (step === 3 && role === "customer" && !city.trim()) {
      setError("Ville requise.");
      return;
    }
    if (step === 3 && role === "merchant" && (!shopLocation.city.trim() || !shopLocation.address.trim())) {
      setError("Ville et adresse de la boutique requises.");
      return;
    }
    setStep((n) => Math.min(n + 1, total));
  };

  const submit = async () => {
    if (!role) {
      setError("Choisis ton espace.");
      return;
    }
    if (role === "merchant" && publish && !hasValidLocation(shopLocation)) {
      setError("Ajoute la position de la boutique avant de la publier, ou choisis le mode brouillon.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await completeGoogleSignup({
      role,
      premium: role === "merchant" ? premium : false,
      name: name.trim(),
      phone: phone.trim() || null,
      city: role === "merchant" ? shopLocation.city.trim() || null : city.trim() || null,
      address: role === "merchant" ? shopLocation.address.trim() || null : null,
      responsible: role === "merchant" ? name.trim() || null : null,
      shop: role === "merchant" ? {
        name: shopName.trim(),
        city: shopLocation.city.trim() || null,
        address: shopLocation.address.trim() || null,
        neighbourhood: shopLocation.neighbourhood.trim() || null,
        latitude: shopLocation.latitude,
        longitude: shopLocation.longitude,
        phone: shopPhone.trim() || null,
        responsible: name.trim() || null,
        publish,
      } : undefined,
    });
    if (!res.ok || !res.user) {
      setBusy(false);
      setError(res.error ?? "Création impossible.");
      return;
    }
    onDone(res.user);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E9DDF2] p-4">
      <div className="w-full max-w-[420px] space-y-3 rounded-2xl border border-[#E9DDF2] bg-white p-5 shadow-lg">
        <div>
          <h1 className="text-[17px] font-bold text-[#21152C]">Un dernier pas</h1>
          <p className="text-[11px] text-[#81748A]">
            {step === 1
              ? "1· Choisis ton espace."
              : step === 2
                ? "2· Tes informations."
                : step === 3
                  ? "3· Ta localisation."
                  : "4· Publication de la boutique."}
          </p>
        </div>

        {step === 1 && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setRole("customer")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-[12px] font-bold ${
                  role === "customer"
                    ? "border-transparent bg-[#E91E83] text-white"
                    : "border-[#E9DDF2] text-[#81748A]"
                }`}
              >
                <Wallet size={15} /> Client
              </button>
              <button
                onClick={() => setRole("merchant")}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-3 text-[12px] font-bold ${
                  role === "merchant"
                    ? "border-transparent bg-[#E91E83] text-white"
                    : "border-[#E9DDF2] text-[#81748A]"
                }`}
              >
                <Store size={15} /> Commerçant
              </button>
            </div>
            {role === "merchant" && <PlanPicker premium={premium} onChange={setPremium} />}
          </>
        )}

        {step === 2 && (
          <div className="space-y-2">
            <Field value={name} onChange={setName} placeholder="Nom complet *" />
            <Field value={phone} onChange={setPhone} placeholder="Ton téléphone *" />
            {role === "merchant" && (
              <>
                <Field value={shopName} onChange={setShopName} placeholder="Nom de la boutique *" />
                <Field value={shopPhone} onChange={setShopPhone} placeholder="Téléphone de la boutique" />
              </>
            )}
          </div>
        )}

        {step === 3 &&
          (role === "merchant" ? (
            <ShopLocationFields value={shopLocation} onChange={setShopLocation} />
          ) : (
            <Field value={city} onChange={setCity} placeholder="Ville *" />
          ))}

        {step === 4 && role === "merchant" && (
          <label className="flex items-start gap-2 text-[11px] text-[#81748A]">
            <input
              type="checkbox"
              checked={publish}
              onChange={(e) => setPublish(e.target.checked)}
              className="mt-0.5 accent-[#E91E83]"
            />
            <span>
              <strong>Publier la boutique</strong> — visible uniquement si la position est définie.
              Décoche pour enregistrer un brouillon.
            </span>
          </label>
        )}

        {error && <p className="text-[11px] font-semibold text-rose-600">{error}</p>}

        {step > 1 && (
          <button
            onClick={() => { setError(""); setStep((n) => Math.max(n - 1, 1)); }}
            className="text-[11px] font-semibold text-[#81748A] hover:underline"
          >
            ← Étape précédente
          </button>
        )}

        <button
          onClick={() => (step < total ? next() : void submit())}
          disabled={busy || (step === 1 && !role)}
          className="w-full rounded-xl bg-[#E91E83] py-3 text-[15px] font-semibold text-white disabled:opacity-40"
        >
          {busy ? "Un instant…" : step < total ? "Continuer" : "Terminer"}
        </button>
      </div>
    </div>
  );
}
