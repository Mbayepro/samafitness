"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import QRCode from "qrcode";
import { X, RefreshCw, Printer, Share2, MessageSquare, Download, AlertTriangle, CheckCircle2, Copy, Camera } from "lucide-react";
import type { Member } from "@/lib/gym-store";
import { formatSenegalPhoneForWhatsApp } from "@/lib/whatsapp";
import { logger } from "@/lib/logger";
import { formatMemberNumber } from "./ui/AdminFormatters";
import { regenerateMemberQrTokenAction, updateMemberPhotoAction } from "@/app/actions/gym-actions";
import { compressMemberPhotoFile, getMemberInitials } from "@/lib/member-photo";

interface MemberBadgeCardModalProps {
  member: Member | null;
  onClose: () => void;
  onMemberUpdated?: (updated: Member) => void;
}

// Résolution 2x ultra haute définition (ratio strict 85.6 x 54 mm = 1.585)
const CARD_WIDTH = 2024;
const CARD_HEIGHT = 1276;

/** Formate "Membre depuis MM/AAAA" */
function formatMemberSince(dateStr?: string | null): string {
  if (!dateStr) return "";
  try {
    const trimmed = dateStr.trim();
    const match = trimmed.match(/^(\d{4})-(\d{2})/);
    if (match) {
      return `${match[2]}/${match[1]}`;
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const year = d.getFullYear();
      return `${month}/${year}`;
    }
  } catch {
    // Ignorer
  }
  return "";
}

/** Ajuste dynamiquement la taille du texte ou tronque pour éviter tout débordement */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number
): { size: number; text: string } {
  let size = initialSize;
  while (size >= minSize) {
    ctx.font = `bold ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { size, text };
    }
    size -= 2;
  }
  // Si encore trop grand à la taille minimale, tronquer avec ellipse
  ctx.font = `bold ${minSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  let truncated = text;
  while (truncated.length > 2 && ctx.measureText(truncated + "…").width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return { size: minSize, text: truncated + "…" };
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
  
  // Fichier PNG et URL pré-générés à l'avance pour navigator.share synchrone
  const [preparedFile, setPreparedFile] = useState<File | null>(null);
  const [preparedDataUrl, setPreparedDataUrl] = useState<string>("");
  const [preparedKey, setPreparedKey] = useState<string>("");

  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isSavingPhoto, setIsSavingPhoto] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "info" | "error"; text: string } | null>(null);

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

  // 1. Génération du QR Code HD (noir sur fond blanc, marge >= 4 modules)
  useEffect(() => {
    if (!member) return;

    // Le QR code contient EXCLUSIVEMENT le jeton opaque sécurisé
    const token = member.qr_token || member.id;

    QRCode.toDataURL(token, {
      width: 700,
      margin: 4, // 4 modules de marge blanche stricts
      color: {
        dark: "#000000",
        light: "#ffffff",
      },
      errorCorrectionLevel: "H",
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => logger.error({ err }, "Erreur génération QR Code membre"));
  }, [member]);

  // 2. Rendu de la carte HD (2024 x 1276 px) sur canvas
  const renderCardToCanvas = useCallback(async (): Promise<{ dataUrl: string; blob: Blob } | null> => {
    if (!member || !qrDataUrl) return null;

    try {
      if (typeof document !== "undefined" && document.fonts) {
        await document.fonts.ready;
      }
    } catch {
      // Ignorer si l'API des polices n'est pas disponible
    }

    const canvas = canvasRef.current || document.createElement("canvas");
    canvas.width = CARD_WIDTH;
    canvas.height = CARD_HEIGHT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Fond sombre épuré avec halo athlétique
    const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, CARD_HEIGHT);
    bgGrad.addColorStop(0, "#141619");
    bgGrad.addColorStop(0.55, "#0d0e11");
    bgGrad.addColorStop(1, "#070809");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT);

    // Motif géométrique athlétique subtil en filigrane (bandes obliques)
    ctx.save();
    ctx.strokeStyle = "rgba(163, 230, 53, 0.035)";
    ctx.lineWidth = 28;
    for (let x = -400; x < CARD_WIDTH + 600; x += 110) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x - 450, CARD_HEIGHT);
      ctx.stroke();
    }
    ctx.restore();

    // Bordure extérieure sobre
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, CARD_WIDTH - 6, CARD_HEIGHT - 6);

    // Liseré supérieur sport lime + ambre
    const topBarGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH, 0);
    topBarGrad.addColorStop(0, "#a3e635");
    topBarGrad.addColorStop(0.7, "#84cc16");
    topBarGrad.addColorStop(1, "#f59e0b");
    ctx.fillStyle = topBarGrad;
    ctx.fillRect(0, 0, CARD_WIDTH, 16);

    // ── EN-TÊTE : MARQUE SAMBA FITNESS & NUMÉRO ───────────────────────
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 68px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("SAMBA", 100, 130);

    const sambaWidth = ctx.measureText("SAMBA ").width;
    ctx.fillStyle = "#a3e635";
    ctx.fillText("FITNESS", 100 + sambaWidth, 130);

    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.letterSpacing = "4px";
    ctx.fillText("SALLE DE SPORT • NDIOUM, SÉNÉGAL", 100, 180);
    ctx.letterSpacing = "0px";

    // Badge Numéro de membre court (ex: SF-0001)
    const memberNumText = formatMemberNumber(member.member_number, member.id);
    const numBoxWidth = 340;
    const numBoxHeight = 90;
    const numX = CARD_WIDTH - 100 - numBoxWidth;
    const numY = 70;

    ctx.fillStyle = "rgba(163, 230, 53, 0.12)";
    ctx.strokeStyle = "rgba(163, 230, 53, 0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(numX, numY, numBoxWidth, numBoxHeight, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a3e635";
    ctx.font = "bold 44px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText(memberNumText, numX + numBoxWidth / 2, numY + 60);
    ctx.textAlign = "left";

    // Ligne séparatrice sous l'en-tête
    ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 228);
    ctx.lineTo(CARD_WIDTH - 100, 228);
    ctx.stroke();

    // ── COLONNE GAUCHE : PORTRAIT 320x320 + MÉTADONNÉES + NOM PLEINE LARGEUR ─
    const qrContainerSize = 660;
    const qrContainerX = CARD_WIDTH - 100 - qrContainerSize; // 1264
    const qrContainerY = 285;
    const leftColumnWidth = qrContainerX - 100 - 74; // 1090 px libres sans jamais toucher le QR

    const photoSize = 320;
    const photoX = 100;
    const photoY = 285;
    let drewPhoto = false;

    if (member.photo_url) {
      try {
        const photoImg = new Image();
        photoImg.crossOrigin = "anonymous";
        photoImg.src = member.photo_url;
        await new Promise((resolve, reject) => {
          if (photoImg.complete) resolve(null);
          else {
            photoImg.onload = () => resolve(null);
            photoImg.onerror = () => reject(new Error("photo load error"));
          }
        });

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(photoX, photoY, photoSize, photoSize, 40);
        ctx.clip();
        ctx.drawImage(photoImg, photoX, photoY, photoSize, photoSize);
        ctx.restore();

        // Double encadrement VIP vert lime autour de la photo
        ctx.strokeStyle = "#a3e635";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.roundRect(photoX, photoY, photoSize, photoSize, 40);
        ctx.stroke();

        drewPhoto = true;
      } catch {
        drewPhoto = false;
      }
    }

    if (!drewPhoto) {
      // Médaillon monogramme élégant si la photo n'a pas encore été prise
      const avatarGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoSize, photoY + photoSize);
      avatarGrad.addColorStop(0, "#1c2026");
      avatarGrad.addColorStop(1, "#101216");
      ctx.fillStyle = avatarGrad;
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoSize, photoSize, 40);
      ctx.fill();

      ctx.strokeStyle = "rgba(163, 230, 53, 0.4)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoSize, photoSize, 40);
      ctx.stroke();

      ctx.fillStyle = "#a3e635";
      ctx.font = "bold 108px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(getMemberInitials(member.full_name), photoX + photoSize / 2, photoY + 200);
      ctx.textAlign = "left";
    }

    // Informations à droite du portrait (x = 464)
    const metaX = photoX + photoSize + 44;

    // Pill "CARTE MEMBRE OFFICIELLE"
    ctx.fillStyle = "rgba(163, 230, 53, 0.13)";
    ctx.strokeStyle = "rgba(163, 230, 53, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(metaX, 300, 390, 54, 27);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a3e635";
    ctx.beginPath();
    ctx.arc(metaX + 28, 327, 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#bef264";
    ctx.font = "bold 21px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("CARTE MEMBRE OFFICIELLE", metaX + 48, 335);

    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.font = "bold 21px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("IDENTIFIANT CLUB", metaX, 425);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 44px 'Courier New', monospace";
    ctx.fillText(memberNumText, metaX, 478);

    const memberSince = formatMemberSince(member.created_at || member.start_date);
    if (memberSince) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
      ctx.font = "600 27px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
      ctx.fillText(`Membre depuis ${memberSince}`, metaX, 550);
    }

    // Titulaire en grand sur toute la largeur de la colonne gauche (1090 px)
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("TITULAIRE DE LA CARTE", 100, 695);

    const displayFullName = member.full_name.trim().toUpperCase();
    const fitted = fitText(ctx, displayFullName, leftColumnWidth, 74, 38);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${fitted.size}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
    ctx.fillText(fitted.text, 100, 785);

    // Bandeau de sécurité anti-fraude sous le nom
    ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
    ctx.strokeStyle = "rgba(163, 230, 53, 0.28)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(100, 860, leftColumnWidth, 74, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#a3e635";
    ctx.beginPath();
    ctx.arc(136, 897, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
    ctx.font = "600 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText("Carte personnelle & incessible  •  Identité vérifiée à l'entrée", 162, 905);

    // ── SECTION DROITE : QR CODE SÉCURISÉ (Contraste maximal) ───────────
    const qrImage = new Image();
    qrImage.src = qrDataUrl;
    await new Promise((resolve) => {
      if (qrImage.complete) resolve(null);
      else qrImage.onload = () => resolve(null);
    });

    // Boîte blanche nette avec ombre douce
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(qrContainerX, qrContainerY, qrContainerSize, qrContainerSize, 32);
    ctx.fill();
    ctx.restore();

    const qrPadding = 32;
    ctx.drawImage(
      qrImage,
      qrContainerX + qrPadding,
      qrContainerY + qrPadding,
      qrContainerSize - qrPadding * 2,
      qrContainerSize - qrPadding * 2
    );

    // Libellé sous QR
    ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
    ctx.font = "bold 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SCANNER À L'ACCUEIL", qrContainerX + qrContainerSize / 2, qrContainerY + qrContainerSize + 52);
    ctx.textAlign = "left";

    // ── PIED DE CARTE SÉPARÉ : DEUX ZONES DISTINCTES SANS CHEVAUCHEMENT ─
    ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(100, 1132);
    ctx.lineTo(CARD_WIDTH - 100, 1132);
    ctx.stroke();

    // Zone gauche : Adresse de la salle
    ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
    ctx.font = "500 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Samba Fitness • Route nationale, face à la Mairie, Ndioum", 100, 1198);

    // Zone droite : Téléphone officiel
    ctx.fillStyle = "#a3e635";
    ctx.font = "bold 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("Tél : +221 78 957 35 53", CARD_WIDTH - 100, 1198);
    ctx.textAlign = "left";

    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
    if (!blob) return null;

    return { dataUrl, blob };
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

    renderCardToCanvas().then((res) => {
      if (isCancelled || !res) return;
      const fileName = `carte-samba-${member.full_name.toLowerCase().replace(/[^a-z0-9]/g, "-")}.png`;
      const file = new File([res.blob], fileName, { type: "image/png" });
      setPreparedFile(file);
      setPreparedDataUrl(res.dataUrl);
      setPreparedKey(currentCardKey);
    });

    return () => {
      isCancelled = true;
    };
  }, [member, qrDataUrl, currentCardKey, renderCardToCanvas]);

  if (!member) return null;

  const memberNumFormatted = formatMemberNumber(member.member_number, member.id);
  const memberSince = formatMemberSince(member.created_at || member.start_date);

  // Téléchargement de secours
  const triggerDownload = (msg = "Image téléchargée. Joignez-la dans WhatsApp.") => {
    if (!preparedDataUrl && !preparedFile) return;
    try {
      const url = preparedDataUrl || (preparedFile ? URL.createObjectURL(preparedFile) : "");
      const fileName = `carte-samba-${member.full_name.toLowerCase().replace(/[^a-z0-9]/g, "-")}.png`;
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

  // Gestionnaire de clic immédiat pour navigator.share (AUCUN await avant l'appel !)
  const handleShareCard = () => {
    if (!preparedFile) {
      setFeedback({ type: "info", text: "Génération de la carte en cours, veuillez patienter…" });
      return;
    }

    // 1. Si navigator.share et canShare supportent les fichiers (smartphone moderne en HTTPS)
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
          // Si l'utilisateur clique sur "Annuler" dans la feuille de partage, ignorer silencieusement
          if (error?.name === "AbortError") {
            return;
          }
          console.error("Erreur navigator.share :", err);
          // Toute autre erreur bascule sur le téléchargement assisté
          triggerDownload("Partage direct indisponible. Image téléchargée, joignez-la dans WhatsApp.");
        });
      return;
    }

    // 2. Si le partage de fichier n'est pas supporté (ex: desktop Chrome/Firefox)
    triggerDownload("Image téléchargée. Joignez-la dans WhatsApp.");
  };

  // Action : Message WhatsApp texte seul avec format 221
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

  // Action : Régénérer le QR Code (invalidation de l'ancien)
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-member-badge,
          #printable-member-badge * {
            visibility: visible !important;
          }
          #printable-member-badge {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 85.6mm !important;
            height: 54mm !important;
            max-width: 85.6mm !important;
            max-height: 54mm !important;
            margin: 0 !important;
            padding: 0 !important;
            border-radius: 0 !important;
            border: none !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            box-shadow: none !important;
          }
          @page {
            size: 85.6mm 54mm;
            margin: 0;
          }
        }
      `}</style>

      {/* Canvas invisible haute définition (2024 x 1276 px) */}
      <canvas ref={canvasRef} className="hidden" />

      <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-white/15 bg-[#121214] p-5 shadow-2xl">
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
                Format carte bancaire (85,6 × 54 mm) • Jeton opaque sécurisé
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

        {/* Retours visibles (Succès, Téléchargement, Erreur) */}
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

        {/* ── APERÇU RÉEL PIXEL-POUR-PIXEL DE LA CARTE HD (2024 × 1276 px, Ratio ISO 85.6 × 54 mm) ── */}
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

        {/* ── ACTIONS : ENVOI, WHATSAPP, IMPRESSION, IMAGE HD, RÉGÉNÉRATION ─ */}
        <div className="mt-4 space-y-2">
          {/* Boutons principaux */}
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
              <span>{isPreparing ? "Préparation…" : "Envoyer la carte"}</span>
            </button>

            <a
              href={whatsappTextUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 transition"
              title="Ouvre WhatsApp avec le message récapitulatif textuel"
            >
              <MessageSquare size={14} strokeWidth={2} />
              <span>Message WhatsApp (texte seul)</span>
            </a>
          </div>

          {/* Outils secondaires */}
          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-white/5">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition"
              title="Imprime la carte seule au format 85.6 x 54 mm"
            >
              <Printer size={13} />
              <span>Imprimer</span>
            </button>

            <button
              type="button"
              onClick={() => triggerDownload("Image haute définition téléchargée.")}
              disabled={isPreparing}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white hover:bg-white/10 transition disabled:opacity-50"
              title="Télécharger l'image PNG haute définition (2024 x 1276 px)"
            >
              <Download size={13} />
              <span>Image HD</span>
            </button>

            <button
              type="button"
              onClick={() => setShowRegenConfirm(true)}
              className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-medium text-white/70 hover:bg-white/10 hover:text-white transition"
              title="Génère un nouveau jeton QR si la carte a été égarée ou compromise"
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
