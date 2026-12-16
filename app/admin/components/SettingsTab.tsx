"use client";

import { useState, type FormEvent } from "react";
import { Users, Globe, ShoppingBag, ShieldCheck } from "lucide-react";
import type { SiteContentType } from "@/lib/content-store";
import type { FeedbackKind } from "@/app/admin/admin-types";
import StaffTab from "./StaffTab";
import SiteSettingsTab from "./SiteSettingsTab";
import ShopEditorTab from "./ShopEditorTab";
import CdpComplianceTab from "./CdpComplianceTab";

interface SettingsTabProps {
  currentAdminEmail: string;
  content: SiteContentType | null;
  setContent: React.Dispatch<React.SetStateAction<SiteContentType | null>>;
  isPending: boolean;
  supabaseConfigured: boolean;
  showFeedback: (type: FeedbackKind, text: string) => void;
  onSaveClubInfo: (e: FormEvent<HTMLFormElement>) => void;
  onResetDefaults: () => void;
  onSavePlans: (e: FormEvent) => void;
  onSaveShop?: (e: FormEvent) => void;
  onSaveCoach: (e: FormEvent<HTMLFormElement>) => void;
  onSaveFAQ: (e: FormEvent) => void;
}

export default function SettingsTab({
  currentAdminEmail,
  content,
  setContent,
  isPending,
  supabaseConfigured,
  showFeedback,
  onSaveClubInfo,
  onResetDefaults,
  onSavePlans,
  onSaveShop,
  onSaveCoach,
  onSaveFAQ,
}: SettingsTabProps) {
  const [subSection, setSubSection] = useState<"staff" | "shop" | "site" | "cdp">("shop");
  const shopEnabled = Boolean(content?.shop?.enabled);

  return (
    <div className="space-y-6">
      {/* Sélecteur de sous-section */}
      <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-4">
        <button
          type="button"
          onClick={() => setSubSection("shop")}
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-xs font-medium transition min-h-[40px] ${
            subSection === "shop"
              ? "bg-amber-400 text-black font-bold"
              : "border border-amber-400/30 bg-amber-400/10 text-amber-300 hover:border-amber-400/60"
          }`}
        >
          <ShoppingBag size={16} strokeWidth={1.75} />
          <span>Boutique & Serviettes (Samba Shop)</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
              subSection === "shop"
                ? "bg-black/20 text-black"
                : shopEnabled
                ? "bg-emerald-500/20 text-emerald-300"
                : "bg-white/10 text-white/60"
            }`}
          >
            {shopEnabled ? "Actif" : "Masqué"}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubSection("staff")}
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-xs font-medium transition min-h-[40px] ${
            subSection === "staff"
              ? "bg-white text-black font-semibold"
              : "border border-white/10 bg-white/5 text-white/70 hover:border-white/30 hover:text-white"
          }`}
        >
          <Users size={16} strokeWidth={1.75} />
          <span>Équipe & Gérants</span>
        </button>

        <button
          type="button"
          onClick={() => setSubSection("site")}
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-xs font-medium transition min-h-[40px] ${
            subSection === "site"
              ? "bg-white text-black font-semibold"
              : "border border-white/10 bg-white/5 text-white/70 hover:border-white/30 hover:text-white"
          }`}
        >
          <Globe size={16} strokeWidth={1.75} />
          <span>Réglages du Site</span>
          <span
            className={`h-2 w-2 rounded-full ${
              supabaseConfigured ? "bg-emerald-400" : "bg-amber-400"
            }`}
            title={supabaseConfigured ? "Supabase connecté" : "Supabase hors-ligne"}
          />
        </button>

        <button
          type="button"
          onClick={() => setSubSection("cdp")}
          className={`flex items-center gap-2 rounded-[8px] px-4 py-2 text-xs font-medium transition min-h-[40px] ${
            subSection === "cdp"
              ? "bg-lime-400 text-black font-bold"
              : "border border-lime-400/30 bg-lime-400/10 text-lime-300 hover:border-lime-400/60"
          }`}
        >
          <ShieldCheck size={16} strokeWidth={1.75} />
          <span>Conformité CDP</span>
        </button>
      </div>

      {subSection === "shop" && content && onSaveShop && (
        <ShopEditorTab
          content={content}
          setContent={setContent}
          isPending={isPending}
          onSubmit={onSaveShop}
        />
      )}

      {subSection === "staff" && (
        <StaffTab currentAdminEmail={currentAdminEmail} showFeedback={showFeedback} />
      )}

      {subSection === "site" && (
        <SiteSettingsTab
          content={content}
          setContent={setContent}
          isPending={isPending}
          supabaseConfigured={supabaseConfigured}
          showFeedback={showFeedback}
          onSaveClubInfo={onSaveClubInfo}
          onResetDefaults={onResetDefaults}
          onSavePlans={onSavePlans}
          onSaveShop={onSaveShop}
          onSaveCoach={onSaveCoach}
          onSaveFAQ={onSaveFAQ}
        />
      )}

      {subSection === "cdp" && (
        <CdpComplianceTab
          content={content}
          setContent={setContent}
          showFeedback={showFeedback}
        />
      )}
    </div>
  );
}
