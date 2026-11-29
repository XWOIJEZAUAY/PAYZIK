import { RotateCcw, Camera, Globe } from "lucide-react";
import { useState } from "react";
import type { Store } from "../../state/store";
import { Button, Card } from "../../components/ui";
import { getAiLangMode, setAiLangMode, aiLangLabel, type AiLangMode } from "../../lib/aiLang";

export function SettingsView({ store }: { store: Store }) {
  const [lang, setLang] = useState<AiLangMode>(getAiLangMode());
  const changeLang = (l: AiLangMode) => {
    setAiLangMode(l);
    setLang(l);
  };
  const label = (l: AiLangMode) => (l === "auto" ? "Auto (détection)" : aiLangLabel(l));

  return (
    <div className="mx-auto w-full max-w-xl space-y-4 p-6">
      <div>
        <h2 className="text-lg font-black text-ink">Paramètres</h2>
        <p className="text-sm text-slate-400">Magasin, données et préférences</p>
      </div>
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-600">Magasin</span>
          <span className="font-bold text-ink">Hanout Central</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-600">Caissier</span>
          <span className="font-bold text-ink">Youssef</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-600">Devise</span>
          <span className="font-bold text-ink">Dirham (DH)</span>
        </div>
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-slate-600">Persistance</span>
          <span className="font-bold text-ink">Supabase + cache local</span>
        </div>
      </Card>

      <Card className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Globe size={16} className="text-brand" />
          <p className="text-sm font-bold text-ink">Langue de l'agent IA</p>
        </div>
        <p className="text-xs text-slate-400">
          En mode Auto, l'IA détecte la langue de ta dictée et répond dans la même langue.
        </p>
        <div className="flex gap-2">
          {(["auto", "darija", "tachelhit"] as AiLangMode[]).map((l) => (
            <button
              key={l}
              onClick={() => changeLang(l)}
              className={
                "flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition-all " +
                (lang === l
                  ? "border-brand bg-brand text-white shadow-sm"
                  : "bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800")
              }
            >
              {label(l)}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-400">
          Actuel : <strong>{label(lang)}</strong>
        </p>
      </Card>

      <Card className="space-y-3 p-5">
        <div className="flex items-center gap-2">
          <Camera size={16} className="text-brand" />
          <p className="text-sm font-bold text-ink">Images des produits</p>
        </div>
        <p className="text-xs text-slate-400">
          Recherche automatique sur <strong>Open Food Facts</strong> (sans clé,
          sans compte) pour les produits sans photo, plus capture photo / import
          manuel (redimensionné à 300 px max, stocké localement). Les photos du
          commerçant sont prioritaires pour les produits locaux et en vrac.
        </p>
      </Card>

      <Card className="flex items-center justify-between p-5">
        <div>
          <p className="text-sm font-bold text-ink">Réinitialiser mes données</p>
          <p className="text-xs text-slate-400">
            Supprime produits, clients, ventes et cartes de ce compte.
          </p>
        </div>
        <Button variant="danger" onClick={store.resetAll}>
          <RotateCcw size={15} /> Réinitialiser
        </Button>
      </Card>
    </div>
  );
}