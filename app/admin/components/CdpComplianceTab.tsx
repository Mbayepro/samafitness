"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { ShieldCheck, Trash2, UserX, Download, FileCheck2, ExternalLink } from "lucide-react";
import type { SiteContentType } from "@/lib/content-store";
import type { FeedbackKind } from "@/app/admin/admin-types";
import {
  purgeExpiredPersonalDataAction,
  erasePersonDataAction,
  saveCdpReceiptAction,
} from "@/app/actions/cdp-actions";

interface CdpComplianceTabProps {
  content: SiteContentType | null;
  setContent: Dispatch<SetStateAction<SiteContentType | null>>;
  showFeedback: (type: FeedbackKind, text: string) => void;
}

export default function CdpComplianceTab({
  content,
  setContent,
  showFeedback,
}: CdpComplianceTabProps) {
  const [receiptNumber, setReceiptNumber] = useState(content?.legal?.cdpReceiptNumber || "");
  const [declarationStatus, setDeclarationStatus] = useState(
    content?.legal?.cdpDeclarationStatus ||
      "Dossier de déclaration préparé conformément à la Loi n° 2008-12 (CDP Sénégal)"
  );
  const [savingReceipt, setSavingReceipt] = useState(false);
  const [purging, setPurging] = useState(false);
  const [eraseQuery, setEraseQuery] = useState("");
  const [erasing, setErasing] = useState(false);

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReceipt(true);
    try {
      const res = await saveCdpReceiptAction({
        cdpReceiptNumber: receiptNumber,
        cdpDeclarationStatus: declarationStatus,
      });
      if (!res.success) {
        showFeedback("error", res.error);
        return;
      }
      setContent(res.content);
      showFeedback("success", "Informations de déclaration CDP mises à jour sur le site !");
    } finally {
      setSavingReceipt(false);
    }
  };

  const handlePurgeExpired = async () => {
    if (
      !confirm(
        "Lancer la purge CDP des dossiers expirés ?\n• Prospects non inscrits > 12 mois\n• Candidatures non retenues (+ CV) > 6 mois"
      )
    ) {
      return;
    }
    setPurging(true);
    try {
      const res = await purgeExpiredPersonalDataAction();
      if (!res.success) {
        showFeedback("error", res.error);
        return;
      }
      showFeedback(
        "success",
        `Purge CDP terminée : ${res.deletedLeadsCount} prospect(s) et ${res.deletedCandidatesCount} candidature(s) expirés supprimés.`
      );
    } finally {
      setPurging(false);
    }
  };

  const handleErasePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eraseQuery.trim()) return;
    if (
      !confirm(
        `Confirmer la suppression définitive des demandes de contact et candidatures (+ CV) associées à "${eraseQuery.trim()}" ?`
      )
    ) {
      return;
    }
    setErasing(true);
    try {
      const res = await erasePersonDataAction(eraseQuery);
      if (!res.success) {
        showFeedback("error", res.error);
        return;
      }
      const memberNotice =
        res.matchedMemberNames.length > 0
          ? ` Attention : une fiche adhérent existe aussi (${res.matchedMemberNames.join(", ")}) dans l'onglet Adhérents.`
          : "";
      showFeedback(
        "success",
        `Effacement effectué : ${res.deletedLeads} prospect(s) et ${res.deletedCandidates} candidature(s) supprimés.${memberNotice}`
      );
      setEraseQuery("");
    } finally {
      setErasing(false);
    }
  };

  const handleDownloadTechnicalSheet = () => {
    const clubName = content?.brand?.name || "SAMBA FITNESS";
    const clubAddress = `${content?.contact?.address || "Route nationale, en face de la mairie"}, ${
      content?.contact?.city || "Ndioum"
    }, Sénégal`;
    const clubPhone = content?.contact?.phone || "+221 78 957 35 53";
    const clubEmail = content?.contact?.email || "sambafitness5@gmail.com";

    const docText = `===============================================================================
ANNEXE TECHNIQUE POUR DÉCLARATION AUPRÈS DE LA CDP (www.cdp.sn)
Loi sénégalaise n° 2008-12 du 25 janvier 2008 sur les données personnelles
===============================================================================

1. IDENTIFICATION DU RESPONSABLE DU TRAITEMENT
- Organisme / Enseigne : ${clubName}
- Responsable légal : Samba Diop (Fondateur & Dirigeant)
- Adresse : ${clubAddress}
- Téléphone : ${clubPhone}
- Email de contact & d'exercice des droits : ${clubEmail}

2. FINALITÉS DES TRAITEMENTS DÉCLARÉS
a) Site vitrine & Formulaire de contact : réception des demandes de renseignements et de pré-inscription au club (consentement explicite par case à cocher).
b) Gestion des adhérents de la salle : suivi des abonnements, contrôle d'accès par carte QR code opaque (jeton aléatoire sfc_... sans données personnelles en clair) et registre des encaissements au comptoir (Espèces, Wave, Orange Money — aucune donnée bancaire ni code secret collecté).
c) Recrutement ponctuel du personnel : réception des candidatures et CV en ligne avec consentement explicite.
- Données sensibles (Art. 20 Loi 2008-12) : AUCUNE donnée médicale, biométrique ou de santé n'est collectée.

3. CATÉGORIES DE DONNÉES COLLECTÉES
- Identité & coordonnées : nom, prénom, numéro de téléphone / WhatsApp, email (facultatif).
- Vie professionnelle (uniquement recrutement) : ville, niveau d'expérience, disponibilité, CV.
- Suivi d'abonnement (uniquement adhérents) : formule choisie, dates début/fin, mode et montant de règlement, horodatage de présence.

4. DURÉES DE CONSERVATION & PURGE
- Demandes de contact sans suite : 12 mois maximum.
- Dossiers de candidature et CV non retenus : 6 mois maximum après clôture du recrutement.
- Adhérents & pièces comptables : durée de l'abonnement + délais légaux comptables au Sénégal.
(Un outil de purge automatisée est intégré au panneau d'administration.)

5. MESURES DE SÉCURITÉ TECHNIQUES & ORGANISATIONNELLES
- Chiffrement intégral des flux HTTPS / TLS 1.3 + en-têtes CSP, HSTS et anti-clickjacking.
- Base de données PostgreSQL isolée par Row-Level Security (RLS) avec liste blanche stricte des administrateurs (super_admin / receptionist).
- Stockage des CV dans un compartiment privé non indexable (accès uniquement par URL signée temporaire de 5 minutes réservée à l'administrateur authentifié).
- Limitation anti-abus (Rate Limiting) et protection anti-robots sur tous les formulaires publics.
- Zéro cookie publicitaire ou traceur commercial tiers.

6. HÉBERGEMENT & SOUS-TRAITANTS TECHNIQUES (ART. 49 À 51)
- Hébergement applicatif web : Vercel Inc. (HTTPS/TLS, certifié ISO 27001 / SOC 2).
- Base de données & stockage chiffré : Supabase Inc. (PostgreSQL chiffré AES-256 au repos).
- Envoi d'emails transactionnels : Brevo / Sendinblue SAS (France - Union Européenne, conforme RGPD, pays reconnu à protection adéquate).

7. EXERCICE DES DROITS DES PERSONNES CONCERNÉES (ART. 58 À 69)
- Droit d'information : pages publiques /mentions-legales et /confidentialite accessibles en permanence.
- Droits d'accès, de rectification, d'opposition et de suppression : sur simple demande à ${clubEmail}, au ${clubPhone} ou à l'accueil de la salle à Ndioum (outil d'effacement rapide intégré à l'espace Admin).
===============================================================================
Document généré depuis l'application ${clubName} le ${new Date().toLocaleDateString("fr-FR")}.
`;

    const blob = new Blob([docText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Annexe_Technique_CDP_SambaFitness.txt";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* En-tête & Téléchargement Annexe Technique CDP */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-lime-400/30 bg-gradient-to-r from-lime-950/30 via-[#121212] to-black p-5 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-lime-400/40 bg-lime-400/10 px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-lime-300">
            <ShieldCheck size={12} />
            <span>Loi n° 2008-12 • CDP Sénégal</span>
          </div>
          <h3 className="text-base font-black uppercase text-white sm:text-lg">
            Conformité Données Personnelles &amp; Registre CDP
          </h3>
          <p className="text-xs text-white/60">
            Gérez votre récépissé officiel CDP, purgez les dossiers expirés et traitez les demandes de suppression en 1 clic.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadTechnicalSheet}
            className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-lime-300"
          >
            <Download size={14} />
            <span>Télécharger Annexe CDP</span>
          </button>
          <a
            href="https://www.cdp.sn"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-white/10 transition"
          >
            <span>Site cdp.sn</span>
            <ExternalLink size={13} />
          </a>
        </div>
      </div>

      {/* 1. Récépissé officiel CDP */}
      <form
        onSubmit={handleSaveReceipt}
        className="space-y-4 rounded-2xl border border-white/10 bg-[#121212] p-5"
      >
        <div className="flex items-center gap-2 text-white">
          <FileCheck2 size={18} className="text-lime-400" />
          <h4 className="text-sm font-black uppercase">
            1. Numéro de Récépissé CDP (affiché sur les pages légales)
          </h4>
        </div>
        <p className="text-xs text-white/55">
          Dès que la CDP délivre le récépissé de déclaration au club, renseignez son numéro ici : il s&apos;affichera automatiquement sur les pages Mentions Légales et Politique de Confidentialité.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-white/50">
              N° de Récépissé / Autorisation CDP (laisser vide si en cours)
            </label>
            <input
              type="text"
              value={receiptNumber}
              onChange={(e) => setReceiptNumber(e.target.value)}
              placeholder="Ex : 2027-00145/CDP"
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-xs text-white placeholder-white/25 focus:border-lime-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-white/50">
              Mention affichée en attendant le récépissé
            </label>
            <input
              type="text"
              value={declarationStatus}
              onChange={(e) => setDeclarationStatus(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2 text-xs text-white focus:border-lime-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingReceipt}
            className="rounded-xl bg-white px-4 py-2 text-xs font-bold text-black transition hover:bg-white/90 disabled:opacity-50"
          >
            {savingReceipt ? "Enregistrement..." : "Enregistrer le statut CDP"}
          </button>
        </div>
      </form>

      {/* 2. Purge durée de conservation & Droit à l'effacement */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Purge automatique */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-white/10 bg-[#121212] p-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-amber-300">
              <Trash2 size={17} />
              <h4 className="text-sm font-black uppercase text-white">
                2. Purge des durées de conservation (Art. 35)
              </h4>
            </div>
            <p className="text-xs leading-relaxed text-white/60">
              Supprime en un clic les données ayant dépassé la durée annoncée dans votre Politique de Confidentialité :
            </p>
            <ul className="list-disc pl-5 text-xs text-white/70 space-y-1">
              <li>Prospects non convertis de plus de <strong>12 mois</strong></li>
              <li>Candidatures non retenues (+ fichiers CV) de plus de <strong>6 mois</strong></li>
            </ul>
          </div>

          <button
            type="button"
            disabled={purging}
            onClick={handlePurgeExpired}
            className="w-full rounded-xl border border-amber-400/40 bg-amber-400/10 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-400 hover:text-black disabled:opacity-50"
          >
            {purging ? "Purge en cours..." : "Exécuter la purge de conformité"}
          </button>
        </div>

        {/* Droit de suppression individuel */}
        <form
          onSubmit={handleErasePerson}
          className="flex flex-col justify-between space-y-4 rounded-2xl border border-white/10 bg-[#121212] p-5"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-red-400">
              <UserX size={17} />
              <h4 className="text-sm font-black uppercase text-white">
                3. Droit d&apos;opposition &amp; suppression (Art. 62–69)
              </h4>
            </div>
            <p className="text-xs leading-relaxed text-white/60">
              Si un prospect ou un candidat demande le retrait de ses données ou de son CV, entrez son téléphone ou son email pour tout effacer immédiatement.
            </p>
            <input
              type="text"
              value={eraseQuery}
              onChange={(e) => setEraseQuery(e.target.value)}
              placeholder="Ex : 77 123 45 67 ou candidat@gmail.com"
              className="w-full rounded-xl border border-white/10 bg-black/50 px-3.5 py-2.5 text-xs text-white placeholder-white/25 focus:border-red-400 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={erasing || !eraseQuery.trim()}
            className="w-full rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500 hover:text-white disabled:opacity-40"
          >
            {erasing ? "Suppression..." : "Effacer les dossiers de cette personne"}
          </button>
        </form>
      </div>
    </div>
  );
}
