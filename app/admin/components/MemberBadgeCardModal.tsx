"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  X,
  RefreshCw,
  Printer,
  Share2,
  MessageSquare,
  Download,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Camera,
  Scissors,
} from "lucide-react";
import type { Member } from "@/lib/gym-store";
import { formatSenegalPhoneForWhatsApp } from "@/lib/whatsapp";
import { logger } from "@/lib/logger";
import { formatMemberNumber } from "./ui/AdminFormatters";
import { regenerateMemberQrTokenAction, updateMemberPhotoAction } from "@/app/actions/gym-actions";
import { compressMemberPhotoFile } from "@/lib/member-photo";
import {
  formatMemberSince,
  generateMemberQrDataUrl,
  openCalibratedPrintWindow,
  renderA4SheetsHD,
  renderMemberCardHD,
  type RenderedMemberCard,
} from "@/lib/member-card-renderer";

interface MemberBadgeCardModalProps {
  member: Member | null;
  onClose: () => void;
  onMemberUpdated?: (updated: Member) => void;
}

export default function MemberBadgeCardModal({
  member: initialMember,
  onClose,
  onMemberUpdated,
}: MemberBadgeCardModalProps) {
  const [overrideMember, setOverrideMember] = useState<Member | null>(null);
  const member =
    overrideMember && initialMember && overrideMember.id === initialMember.id
      ? overrideMember
      : initialMember;
  const [qrDataUrl, setQrDataUrl] = useState<string>("");

  // Fichier PNG et carte pré-générés à l'avance pour navigator.share synchrone
  const [preparedCard, setPreparedCard] = useState<RenderedMemberCard | null>(null);
  const [preparedFile, setPreparedFile] = useState<File | null>(null);
  const [preparedDataUrl, setPreparedDataUrl] = useState<string>("");
  const [preparedKey, setPreparedKey] = useState<string>("");

  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "info" | "error";
    text: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoUploadOnCard = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !member) return;

    setIsSavingPhoto(true);
    try {
      const compressed = await compressMemberPhotoFile(file);
      const res = await updateMemberPhotoAction(member.id, compressed);
      if (!res.success) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setOverrideMember(res.member);
      onMemberUpdated?.(res.member);
      setFeedback({ type: "success", text: "Photo d'identité ajoutée sur la carte membre !" });
    } catch {
      setFeedback({ type: "error", text: "Impossible de traiter cette photo." });
    } finally {
      setIsSavingPhoto(false);
    }
  };

  // 1. Génération du QR Code HD
  useEffect(() => {
    if (!member) return;
    generateMemberQrDataUrl(member)
      .then((url) => setQrDataUrl(url))
      .catch((err) => logger.error({ err }, "Erreur génération QR Code membre"));
  }, [member]);

  // 2. Rendu de la carte HD (2024 x 1276 px) via le moteur partagé
  const renderCard = useCallback(async (): Promise<RenderedMemberCard | null> => {
    if (!member || !qrDataUrl) return null;
    return renderMemberCardHD(member, qrDataUrl, canvasRef.current);
  }, [member, qrDataUrl]);

  const currentCardKey =
    member && qrDataUrl
      ? `${member.id}|${member.qr_token ?? ""}|${member.photo_url ?? ""}|${member.full_name}|${qrDataUrl}`
      : "";
  const isPreparing = !currentCardKey || preparedKey !== currentCardKey;

  // 3. Préparation automatique de l'image dès l'ouverture de la modale
  useEffect(() => {
    let isCancelled = false;

    if (!member || !qrDataUrl || !currentCardKey) {
      return;
    }

    renderCard().then((res) => {
      if (isCancelled || !res) return;
      const fileName = `${res.safeFileBase}.png`;
      const file = new File([res.blob], fileName, { type: "image/png" });
      setPreparedCard(res);
      setPreparedFile(file);
      setPreparedDataUrl(res.dataUrl);
      setPreparedKey(currentCardKey);
    });

    return () => {
      isCancelled = true;
    };
  }, [member, qrDataUrl, currentCardKey, renderCard]);

  if (!member) return null;

  const memberNumFormatted = formatMemberNumber(member.member_number, member.id);
  const memberSince = formatMemberSince(member.created_at || member.start_date);

  // Téléchargement direct PNG 600 DPI
  const triggerDownload = (msg = "Image téléchargée. Joignez-la dans WhatsApp.") => {
    if (!preparedDataUrl && !preparedFile) return;
    try {
      const url = preparedDataUrl || (preparedFile ? URL.createObjectURL(preparedFile) : "");
      const fileName = preparedCard
        ? `${preparedCard.safeFileBase}.png`
        : `carte-samba-${member.full_name.toLowerCase().replace(/[^a-z0-9]/g, "-")}.png`;
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setFeedback({ type: "info", text: msg });
      setTimeout(() => setFeedback(null), 6000);
    } catch (err) {
      console.error("Erreur lors du téléchargement de la carte :", err);
      setFeedback({ type: "error", text: "Erreur lors du téléchargement de l'image." });
    }
  };

  // Impression sur imprimante A4 classique à taille exacte 85,6 x 54 mm + traits de découpe
  const handlePrintOnA4 = async () => {
    if (!preparedCard) return;
    const sheets = await renderA4SheetsHD([preparedCard]);
    if (sheets.length === 0) return;
    const ok = openCalibratedPrintWindow({
      mode: "a4",
      imageUrls: [sheets[0].dataUrl],
      title: `Carte A4 Taille Réelle — ${member.full_name}`,
    });
    if (!ok) {
      setFeedback({
        type: "error",
        text: "Autorisez la fenêtre pop-up dans votre navigateur pour lancer l'impression.",
      });
    }
  };

  // Impression directe sur imprimante à badges PVC (85,6 x 54 mm sans marge)
  const handlePrintOnPvc = () => {
    if (!preparedDataUrl) return;
    const ok = openCalibratedPrintWindow({
      mode: "pvc",
      imageUrls: [preparedDataUrl],
      title: `Badge PVC 85.6x54mm — ${member.full_name}`,
    });
    if (!ok) {
      window.print();
    }
  };

  // Gestionnaire de clic immédiat pour navigator.share (AUCUN await avant l'appel !)
  const handleShareCard = () => {
    if (!preparedFile) {
      setFeedback({ type: "info", text: "Génération de la carte en cours, veuillez patienter…" });
      return;
    }

    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [preparedFile] })
    ) {
      navigator
        .share({
          files: [preparedFile],
          title: `Carte de membre - ${member.full_name}`,
          text: `Voici votre carte d'accès permanente Samba Fitness Ndioum (${memberNumFormatted}).`,
        })
        .then(() => {
          setFeedback({ type: "success", text: "Carte envoyée avec succès !" });
          setTimeout(() => setFeedback(null), 4000);
        })
        .catch((err: unknown) => {
          const error = err as Error;
          if (error?.name === "AbortError") {
            return;
          }
          console.error("Erreur navigator.share :", err);
          triggerDownload("Partage direct indisponible. Image téléchargée, joignez-la dans WhatsApp.");
        });
      return;
    }

    triggerDownload("Image téléchargée. Joignez-la dans WhatsApp.");
  };

  const cleanPhone = formatSenegalPhoneForWhatsApp(member.phone);
  const whatsappTextUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
    `*SAMBA FITNESS NDIOUM*\n\n` +
      `Bonjour *${member.full_name}* !\n` +
      `Voici votre carte d'accès permanente au club :\n\n` +
      `*Numéro de membre :* ${memberNumFormatted}\n` +
      (memberSince ? `*Adhérent depuis :* ${memberSince}\n\n` : `\n`) +
      `Présentez votre QR code ou votre numéro de membre à l'accueil pour badger votre présence à chaque séance.\n\n` +
      `Bon entraînement chez SAMBA FITNESS !`
  )}`;

  const handleConfirmRegenerate = async () => {
    setIsRegenerating(true);
    try {
      const res = await regenerateMemberQrTokenAction(member.id);
      if (res.success && res.member) {
        setOverrideMember(res.member);
        onMemberUpdated?.(res.member);
        setShowRegenConfirm(false);
        setFeedback({
          type: "success",
          text: "Nouveau QR Code généré. L'ancien QR code est désormais invalide.",
        });
        setTimeout(() => setFeedback(null), 5000);
      }
    } catch (err) {
      console.error("Erreur lors de la régénération du QR :", err);
      setFeedback({ type: "error", text: "Échec de la régénération du QR Code." });
    } finally {
      setIsRegenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/80 p-3 sm:p-4 backdrop-blur-sm">
      <canvas ref={canvasRef} className="hidden" />

      <div className="my-auto w-full max-w-lg max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border border-white/15 bg-[#121214] p-5 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-lime-400/15 text-lime-400 font-mono text-xs font-bold">
              ID
            </span>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <span>Carte permanente Membre</span>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof navigator !== "undefined" && navigator.clipboard) {
                      navigator.clipboard.writeText(memberNumFormatted);
                      setFeedback({
                        type: "success",
                        text: `Numéro ${memberNumFormatted} copié dans le presse-papiers !`,
                      });
                      setTimeout(() => setFeedback(null), 3000);
                    }
                  }}
                  title="Copier le numéro de membre"
                  className="inline-flex items-center gap-1 rounded border border-lime-400/30 bg-lime-400/10 px-2 py-0.5 font-mono text-xs font-bold text-lime-400 hover:bg-lime-400/20 transition"
                >
                  <span>{memberNumFormatted}</span>
                  <Copy size={10} />
                </button>
              </h3>
              <p className="text-[11px] text-white/50">
                Format carte bancaire CR80 (85,6 × 54 mm • 600 DPI)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-7 w-7 items-center justify-center rounded-md text-white/50 hover:bg-white/10 hover:text-white transition"
          >
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-md px-3 py-2 text-xs animate-fade-in ${
              feedback.type === "success"
                ? "border border-lime-400/30 bg-lime-400/10 text-lime-300"
                : feedback.type === "error"
                ? "border border-red-500/30 bg-red-500/10 text-red-300"
                : "border border-white/20 bg-white/10 text-white"
            }`}
          >
            <CheckCircle2 size={14} className="flex-shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {/* ── APERÇU RÉEL PIXEL-POUR-PIXEL DE LA CARTE HD ─────────────────── */}
        <div
          id="printable-member-badge"
          className="mt-4 relative overflow-hidden rounded-2xl border border-white/15 bg-[#0d0e11] shadow-2xl flex items-center justify-center"
          style={{ aspectRatio: "85.6 / 54" }}
        >
          {!isPreparing && preparedDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preparedDataUrl}
              alt={`Carte officielle Samba Fitness de ${member.full_name}`}
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 text-xs text-white/50">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-lime-400 border-t-transparent" />
              <span>Génération de la carte HD (600 DPI)...</span>
            </div>
          )}
        </div>

        {/* ── MODALE CONFIRMATION RÉGÉNÉRATION QR ─────────────────────────── */}
        {showRegenConfirm ? (
          <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3.5 animate-fade-in">
            <div className="flex items-start gap-2.5">
              <AlertTriangle size={18} className="text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <p className="font-bold text-amber-200">
                  Régénérer le jeton QR de {member.full_name} ?
                </p>
                <p className="text-amber-300/80">
                  Cette action invalide immédiatement l&apos;ancien QR Code. Le membre devra utiliser la nouvelle carte.
                </p>
              </div>
            </div>
            <div className="mt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRegenConfirm(false)}
                disabled={isRegenerating}
                className="rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmRegenerate}
                disabled={isRegenerating}
                className="rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-black hover:bg-amber-400"
              >
                {isRegenerating ? "Régénération..." : "Confirmer le remplacement"}
              </button>
            </div>
          </div>
        ) : null}

        {/* ── BOUTON RAPIDE PHOTO D'IDENTITÉ ANTI-FRAUDE ──────────────────── */}
        <div className="mt-3 flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoUploadOnCard}
            className="hidden"
          />
          <div className="text-xs">
            <p className="font-bold text-white">
              {member.photo_url ? "Photo anti-fraude active" : "Aucune photo sur la carte"}
            </p>
            <p className="text-[11px] text-white/50">
              Empêche l&apos;utilisation de la carte par une autre personne
            </p>
          </div>
          <button
            type="button"
            disabled={isSavingPhoto}
            onClick={() => photoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-lime-400/40 bg-lime-400/15 px-3 py-1.5 text-xs font-bold text-lime-300 hover:bg-lime-400 hover:text-black transition disabled:opacity-50"
          >
            <Camera size={13} />
            <span>
              {isSavingPhoto
                ? "Enregistrement..."
                : member.photo_url
                ? "Changer photo"
                : "+ Ajouter photo"}
            </span>
          </button>
        </div>

        {/* ── ACTIONS : ENVOI, IMPRESSION A4 / PVC, IMAGE HD IMPRIMEUR ─────── */}
        <div className="mt-4 space-y-2">
          {/* Envoi digital au membre */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              id="btn-share-member-card"
              type="button"
              onClick={handleShareCard}
              disabled={isPreparing}
              className="flex items-center justify-center gap-2 rounded-md bg-lime-400 px-3.5 py-2.5 text-xs font-bold text-black hover:bg-lime-300 transition disabled:opacity-50"
              title="Partage la carte PNG via le smartphone (navigator.share) ou la télécharge sur PC"
            >
              <Share2 size={14} strokeWidth={2} />
              <span>{isPreparing ? "Préparation…" : "Envoyer la carte (WhatsApp)"}</span>
            </button>

            <a
              href={whatsappTextUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
              title="Ouvre WhatsApp avec le message récapitulatif textuel"
            >
              <MessageSquare size={14} strokeWidth={2} />
              <span>Message WhatsApp (texte)</span>
            </a>
          </div>

          {/* Impression physique & Fichier Imprimeur */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1.5 border-t border-white/5">
            <button
              type="button"
              disabled={isPreparing}
              onClick={() => void handlePrintOnA4()}
              className="flex items-center justify-center gap-1.5 rounded-md border border-lime-400/30 bg-lime-400/10 px-2.5 py-2 text-xs font-semibold text-lime-300 hover:bg-lime-400 hover:text-black transition disabled:opacity-50"
              title="Imprime sur une feuille A4 normale à la vraie taille carte bancaire (85,6 × 54 mm) avec repères de découpe"
            >
              <Scissors size={13} />
              <span>Imprimer A4</span>
            </button>

            <button
              type="button"
              disabled={isPreparing}
              onClick={handlePrintOnPvc}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition disabled:opacity-50"
              title="Imprime directement sur une imprimante à badges PVC (85,6 × 54 mm sans marge)"
            >
              <Printer size={13} />
              <span>Badge PVC</span>
            </button>

            <button
              type="button"
              onClick={() =>
                triggerDownload(
                  "Fichier 600 DPI téléchargé (prêt à envoyer à un imprimeur PVC)."
                )
              }
              disabled={isPreparing}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition disabled:opacity-50"
              title="Télécharge le fichier PNG 600 DPI prêt pour un imprimeur professionnel"
            >
              <Download size={13} />
              <span>Fichier HD</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRegenConfirm(true)}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition"
              title="Génère un nouveau jeton QR si la carte a été perdue"
            >
              <RefreshCw size={13} />
              <span>Régénérer</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
