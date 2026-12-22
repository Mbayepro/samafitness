"use client";

import { useEffect, useMemo, useState } from "react";
import {
  X,
  Printer,
  PackageCheck,
  Download,
  Copy,
  CheckCircle2,
  Scissors,
  Building2,
  CheckSquare,
  Square,
  Sparkles,
} from "lucide-react";
import type { Member } from "@/lib/gym-store";
import { formatMemberNumber } from "./ui/AdminFormatters";
import {
  A4_CARDS_PER_PAGE,
  buildPrinterInstructionsText,
  buildPrinterZipPackage,
  openCalibratedPrintWindow,
  renderA4SheetsHD,
  renderMemberCardHD,
  type RenderedA4Sheet,
  type RenderedMemberCard,
} from "@/lib/member-card-renderer";

interface MemberCardsPrintModalProps {
  isOpen: boolean;
  members: Member[];
  initialSelectedIds: string[];
  onClose: () => void;
}

type PrintTabMode = "self-a4" | "print-shop";

export default function MemberCardsPrintModal({
  isOpen,
  members,
  initialSelectedIds,
  onClose,
}: MemberCardsPrintModalProps) {
  const [mode, setMode] = useState<PrintTabMode>("self-a4");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (initialSelectedIds.length > 0) return initialSelectedIds;
    const active = members.filter((m) => m.status !== "expire").map((m) => m.id);
    return active.slice(0, A4_CARDS_PER_PAGE);
  });

  const [renderedCards, setRenderedCards] = useState<RenderedMemberCard[]>([]);
  const [renderedSheets, setRenderedSheets] = useState<RenderedA4Sheet[]>([]);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [isGenerating, setIsGenerating] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const selectedMembers = useMemo(
    () => members.filter((m) => selectedIds.includes(m.id)),
    [members, selectedIds]
  );

  const filteredPickerMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => {
      const code = formatMemberNumber(m.member_number, m.id).toLowerCase();
      return (
        m.full_name.toLowerCase().includes(q) ||
        code.includes(q) ||
        m.phone.includes(q)
      );
    });
  }, [members, search]);

  const selectionSignature = useMemo(
    () =>
      selectedMembers
        .map((m) => `${m.id}:${m.qr_token ?? ""}:${m.photo_url ?? ""}:${m.full_name}`)
        .join("|"),
    [selectedMembers]
  );

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const run = async () => {
      if (selectedMembers.length === 0) {
        setRenderedCards([]);
        setRenderedSheets([]);
        setIsGenerating(false);
        return;
      }

      setIsGenerating(true);
      setProgressText(`Génération HD des cartes (0/${selectedMembers.length})…`);

      const cards: RenderedMemberCard[] = [];
      for (let i = 0; i < selectedMembers.length; i++) {
        if (cancelled) return;
        setProgressText(
          `Génération HD des cartes (${i + 1}/${selectedMembers.length})…`
        );
        const card = await renderMemberCardHD(selectedMembers[i]);
        if (card) cards.push(card);
      }

      if (cancelled) return;
      setProgressText("Assemblage de la planche A4 calibrée (300 DPI)…");
      const sheets = await renderA4SheetsHD(cards);
      if (cancelled) return;

      setRenderedCards(cards);
      setRenderedSheets(sheets);
      setActiveSheetIdx(0);
      setIsGenerating(false);
      setProgressText("");
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectionSignature, selectedMembers]);

  if (!isOpen) return null;

  const toggleMember = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllActive = () => {
    setSelectedIds(members.filter((m) => m.status !== "expire").map((m) => m.id));
  };

  const selectRecent7Days = () => {
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const recent = members
      .filter((m) => {
        const t = new Date(m.created_at || m.start_date).getTime();
        return !isNaN(t) && t >= cutoff;
      })
      .map((m) => m.id);
    if (recent.length === 0) {
      setFeedback({
        type: "info",
        text: "Aucun inscrit sur les 7 derniers jours. Tous les membres actifs ont été sélectionnés.",
      });
      selectAllActive();
      return;
    }
    setSelectedIds(recent);
  };

  const selectWithPhotosOnly = () => {
    const withPhoto = members.filter((m) => Boolean(m.photo_url)).map((m) => m.id);
    if (withPhoto.length === 0) {
      setFeedback({
        type: "info",
        text: "Aucun membre n'a encore de photo enregistrée.",
      });
      return;
    }
    setSelectedIds(withPhoto);
  };

  const handlePrintA4Sheets = () => {
    if (renderedSheets.length === 0) return;
    const ok = openCalibratedPrintWindow({
      mode: "a4",
      imageUrls: renderedSheets.map((s) => s.dataUrl),
      title: `Planche A4 Cartes Samba Fitness (${renderedCards.length} cartes)`,
    });
    if (!ok) {
      setFeedback({
        type: "error",
        text: "Autorisez l'ouverture de la fenêtre pop-up dans votre navigateur ou téléchargez la planche A4 en PNG.",
      });
    }
  };

  const handlePrintPvcDirect = () => {
    if (renderedCards.length === 0) return;
    const ok = openCalibratedPrintWindow({
      mode: "pvc",
      imageUrls: renderedCards.map((c) => c.dataUrl),
      title: `Badges PVC 85.6x54mm Samba Fitness (${renderedCards.length} cartes)`,
    });
    if (!ok) {
      setFeedback({
        type: "error",
        text: "Autorisez l'ouverture de la fenêtre d'impression dans votre navigateur.",
      });
    }
  };

  const handleDownloadCurrentA4 = () => {
    const sheet = renderedSheets[activeSheetIdx];
    if (!sheet) return;
    const link = document.createElement("a");
    link.href = sheet.dataUrl;
    link.download = `planche-A4-cartes-samba-page-${sheet.pageNumber}-sur-${sheet.totalPages}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setFeedback({
      type: "success",
      text: `Planche A4 (Page ${sheet.pageNumber}/${sheet.totalPages}) téléchargée en haute définition 300 DPI !`,
    });
  };

  const handleDownloadPrinterZip = async () => {
    if (renderedCards.length === 0) return;
    setIsDownloadingZip(true);
    try {
      const zipBlob = await buildPrinterZipPackage(renderedCards, renderedSheets);
      const dateSlug = new Date().toISOString().split("T")[0];
      const url = URL.createObjectURL(zipBlob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `pack-imprimeur-samba-fitness-${renderedCards.length}-cartes-${dateSlug}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 5000);

      setFeedback({
        type: "success",
        text: "Pack Imprimeur (.ZIP) téléchargé ! Envoyez ce fichier ZIP par WhatsApp (en Document) ou sur clé USB à votre imprimeur.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Erreur lors de la création du fichier ZIP.",
      });
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const printerWhatsappMessage = `Bonjour, je souhaite faire tirer *${renderedCards.length} carte(s) membre(s)* pour *SAMBA FITNESS NDIOUM*.\n\n• *Format standard carte bancaire (CR80)* : 85,6 × 54 mm\n• *Impression* : Recto couleur haute définition (fichiers 600 DPI unitaires + planches A4 300 DPI inclus dans le fichier ZIP ci-joint)\n• *Contact* : +221 78 957 35 53\n\nMerci de me confirmer le tarif et le délai.`;

  const handleCopyPrinterBrief = async () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    await navigator.clipboard.writeText(
      buildPrinterInstructionsText(renderedCards)
    );
    setFeedback({
      type: "success",
      text: "Bon de commande détaillé copié ! Collez-le dans WhatsApp ou par email pour votre imprimeur.",
    });
  };

  const currentSheet = renderedSheets[activeSheetIdx] || null;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/85 p-3 sm:p-5 backdrop-blur-sm">
      <div className="my-auto flex max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2.5rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#121214] shadow-2xl">
        {/* ── EN-TÊTE ───────────────────────────────────────────────────── */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-lime-400/15 text-lime-400">
              <Printer size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Centre de Tirage &amp; Pack Imprimeur
              </h3>
              <p className="text-xs text-white/50">
                Imprimez vous-même sur feuille A4 (taille exacte carte bancaire 85,6 × 54 mm) ou générez un dossier prêt pour un imprimeur
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white transition"
            aria-label="Fermer"
          >
            <X size={18} />
          </button>
        </div>

        {/* ── CHOIX DU MODE : MOI-MÊME vs IMPRIMEUR ─────────────────────── */}
        <div className="grid grid-cols-1 gap-2 border-b border-white/10 bg-black/40 px-5 py-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setMode("self-a4")}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
              mode === "self-a4"
                ? "border-lime-400 bg-lime-400/10 text-white"
                : "border-white/10 bg-white/[0.02] text-white/60 hover:text-white"
            }`}
          >
            <Scissors
              size={20}
              className={mode === "self-a4" ? "text-lime-400 shrink-0" : "text-white/40 shrink-0"}
            />
            <div>
              <p className="text-xs font-bold">
                1. Imprimer moi-même (A4 + Plastifieuse ou Machine PVC)
              </p>
              <p className="text-[11px] text-white/50">
                Jusqu&apos;à 8 cartes par feuille A4 à taille réelle + traits de découpe
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode("print-shop")}
            className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
              mode === "print-shop"
                ? "border-lime-400 bg-lime-400/10 text-white"
                : "border-white/10 bg-white/[0.02] text-white/60 hover:text-white"
            }`}
          >
            <Building2
              size={20}
              className={mode === "print-shop" ? "text-lime-400 shrink-0" : "text-white/40 shrink-0"}
            />
            <div>
              <p className="text-xs font-bold">
                2. Payer un imprimeur / Multiservices (Pack .ZIP prêt)
              </p>
              <p className="text-[11px] text-white/50">
                1 clic : cartes PVC 600 DPI + planches A4 + fiche d&apos;instructions imprimeur
              </p>
            </div>
          </button>
        </div>

        {feedback && (
          <div
            className={`mx-5 mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
              feedback.type === "success"
                ? "border border-lime-400/30 bg-lime-400/10 text-lime-300"
                : feedback.type === "error"
                ? "border border-red-500/30 bg-red-500/10 text-red-300"
                : "border border-white/15 bg-white/10 text-white"
            }`}
          >
            <CheckCircle2 size={15} className="shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* ── CORPS : SÉLECTION À GAUCHE + APERÇU / ACTIONS À DROITE ─────── */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* COLONNE GAUCHE : SÉLECTION DES MEMBRES À TIRER */}
          <div className="border-b border-white/10 p-5 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white/80">
                Cartes à tirer ({selectedMembers.length})
              </h4>
              <span className="rounded-full bg-lime-400/15 px-2.5 py-0.5 text-[11px] font-bold text-lime-300">
                {Math.max(1, Math.ceil(selectedMembers.length / A4_CARDS_PER_PAGE))} page(s) A4
              </span>
            </div>

            {/* Raccourcis de sélection */}
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={selectAllActive}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/10"
              >
                Tous les actifs
              </button>
              <button
                type="button"
                onClick={selectRecent7Days}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/10"
              >
                Inscrits 7j
              </button>
              <button
                type="button"
                onClick={selectWithPhotosOnly}
                className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white/80 hover:bg-white/10"
              >
                Avec photo
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="rounded-lg border border-white/10 bg-transparent px-2.5 py-1 text-[11px] font-medium text-white/45 hover:text-white"
              >
                Tout décocher
              </button>
            </div>

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par nom ou SF-0001…"
              className="mt-3 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder-white/30 focus:border-lime-400 focus:outline-none"
            />

            <div className="mt-2.5 max-h-64 space-y-1 overflow-y-auto pr-1 lg:max-h-[360px]">
              {filteredPickerMembers.map((m) => {
                const checked = selectedIds.includes(m.id);
                const code = formatMemberNumber(m.member_number, m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMember(m.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition ${
                      checked
                        ? "border-lime-400/40 bg-lime-400/10 text-white"
                        : "border-white/5 bg-white/[0.02] text-white/65 hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {checked ? (
                        <CheckSquare size={15} className="text-lime-400 shrink-0" />
                      ) : (
                        <Square size={15} className="text-white/30 shrink-0" />
                      )}
                      <span className="truncate font-semibold">{m.full_name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-2">
                      {m.photo_url ? (
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Photo
                        </span>
                      ) : null}
                      <span className="font-mono text-[10px] text-lime-400">
                        {code}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* COLONNE DROITE : APERÇU PLANCHE A4 OU PACK IMPRIMEUR */}
          <div className="p-5 lg:col-span-7">
            {selectedMembers.length === 0 ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 p-8 text-center">
                <Printer size={28} className="text-white/30" />
                <p className="mt-3 text-sm font-bold text-white">
                  Sélectionnez au moins un membre à gauche
                </p>
                <p className="mt-1 text-xs text-white/50">
                  Cochez les membres dont vous voulez tirer les cartes physiques.
                </p>
              </div>
            ) : isGenerating ? (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/30 p-8 text-center">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-lime-400 border-t-transparent" />
                <p className="mt-3 text-sm font-bold text-white">{progressText}</p>
                <p className="mt-1 text-xs text-white/50">
                  Calibrage haute définition 600 DPI &amp; planche A4 300 DPI…
                </p>
              </div>
            ) : mode === "self-a4" ? (
              /* ── MODE 1 : IMPRIMER SOI-MÊME ────────────────────────────── */
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">
                      Aperçu de la planche A4 ({renderedCards.length} carte
                      {renderedCards.length > 1 ? "s" : ""})
                    </h4>
                    <p className="text-[11px] text-white/50">
                      Chaque carte sort exactement à 8,56 × 5,4 cm (taille carte bancaire)
                    </p>
                  </div>

                  {renderedSheets.length > 1 && (
                    <div className="flex items-center gap-1">
                      {renderedSheets.map((s, idx) => (
                        <button
                          key={s.pageNumber}
                          type="button"
                          onClick={() => setActiveSheetIdx(idx)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                            idx === activeSheetIdx
                              ? "bg-lime-400 text-black"
                              : "bg-white/5 text-white/70 hover:bg-white/10"
                          }`}
                        >
                          Page {s.pageNumber}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {currentSheet && (
                  <div className="mx-auto max-w-[340px] overflow-hidden rounded-xl border border-white/20 bg-white p-1.5 shadow-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentSheet.dataUrl}
                      alt={`Planche A4 page ${currentSheet.pageNumber}`}
                      className="h-auto w-full rounded"
                    />
                  </div>
                )}

                {/* Guide ultra simple 3 étapes */}
                <div className="rounded-xl border border-lime-400/20 bg-lime-400/5 p-3 text-xs text-white/80 space-y-1">
                  <p className="font-bold text-lime-300 flex items-center gap-1.5">
                    <Sparkles size={13} />
                    <span>Comment obtenir un résultat propre à la maison ou au cyber :</span>
                  </p>
                  <p>
                    1. Utilisez du <strong>papier photo ou bristol épais (250g)</strong> et laissez l&apos;échelle sur <strong>100 % (Taille réelle)</strong>.
                  </p>
                  <p>
                    2. Découpez en suivant les <strong>traits gris aux coins</strong> puis passez chaque carte dans une <strong>plastifieuse</strong>.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={handlePrintA4Sheets}
                    className="flex items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 py-3 text-xs font-bold text-black hover:bg-lime-300 transition"
                  >
                    <Printer size={15} />
                    <span>
                      Imprimer sur feuille A4 ({renderedSheets.length} page
                      {renderedSheets.length > 1 ? "s" : ""})
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadCurrentA4}
                    className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs font-semibold text-white hover:bg-white/10 transition"
                  >
                    <Download size={15} />
                    <span>Télécharger la planche A4 (.PNG)</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handlePrintPvcDirect}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-[11px] font-medium text-white/70 hover:bg-white/5 hover:text-white transition"
                >
                  <Printer size={13} />
                  <span>
                    Vous avez une machine à badges PVC (Evolis / Zebra) ? Imprimer au format unitaire 85,6 × 54 mm
                  </span>
                </button>
              </div>
            ) : (
              /* ── MODE 2 : PAYER UN IMPRIMEUR ───────────────────────────── */
              <div className="space-y-4">
                <div className="rounded-2xl border border-lime-400/25 bg-lime-400/[0.06] p-4 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-lime-400 text-black">
                      <PackageCheck size={20} />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white">
                        Dossier Imprimeur Clé-en-Main ({renderedCards.length} carte
                        {renderedCards.length > 1 ? "s" : ""})
                      </h4>
                      <p className="mt-0.5 text-xs text-white/65">
                        L&apos;imprimeur n&apos;a aucune mise en page à faire : tout est déjà aux normes internationales CR80 (taille carte bancaire).
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-black/50 p-3 text-xs space-y-1.5 text-white/80">
                    <p className="font-bold text-white">Contenu automatique du fichier .ZIP :</p>
                    <p>
                      • <code className="text-lime-300">cartes-pvc-unitaires-600dpi/</code> — {renderedCards.length} fichier(s) PNG HD individuels nommés par matricule (pour machine à cartes PVC rigides).
                    </p>
                    <p>
                      • <code className="text-lime-300">planches-A4-decoupe-300dpi/</code> — {renderedSheets.length} planche(s) A4 prêtes à couper/plastifier si l&apos;imprimeur travaille sur A4.
                    </p>
                    <p>
                      • <code className="text-lime-300">LISEZ-MOI-IMPRIMEUR.txt</code> — Bon de commande complet avec dimensions exactes (85,6 × 54 mm) et liste de contrôle.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isDownloadingZip}
                    onClick={handleDownloadPrinterZip}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-lime-400 px-4 py-3.5 text-xs font-bold text-black hover:bg-lime-300 transition disabled:opacity-50"
                  >
                    <Download size={16} />
                    <span>
                      {isDownloadingZip
                        ? "Préparation du Pack ZIP…"
                        : `1. Télécharger le Pack Imprimeur (.ZIP — ${renderedCards.length} cartes)`}
                    </span>
                  </button>
                </div>

                {/* Envoi facile du brief à l'imprimeur */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 space-y-3">
                  <p className="text-xs font-bold text-white">
                    2. Envoyer la commande au prestataire (WhatsApp ou Clé USB)
                  </p>
                  <p className="text-[11px] text-white/55">
                    Sur WhatsApp, envoyez le fichier <strong>.ZIP</strong> téléchargé ci-dessus en choisissant <strong>« Joindre → Document »</strong> (pour conserver 100 % de la qualité HD), accompagné de ce message :
                  </p>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={handleCopyPrinterBrief}
                      className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition"
                    >
                      <Copy size={14} />
                      <span>Copier le bon de commande</span>
                    </button>

                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(printerWhatsappMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
                    >
                      <span>Envoyer les instructions sur WhatsApp</span>
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
