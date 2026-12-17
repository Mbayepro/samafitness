import QRCode from "qrcode";
import type { Member } from "@/lib/gym-store";
import { formatMemberNumber } from "@/app/admin/components/ui/AdminFormatters";
import { getMemberInitials } from "@/lib/member-photo";

// Format officiel carte bancaire ISO/IEC 7810 ID-1 (CR80) : 85,60 × 53,98 mm
// Résolution 600 DPI pour imprimantes PVC professionnelles : 2024 × 1276 px
export const CARD_WIDTH_PX = 2024;
export const CARD_HEIGHT_PX = 1276;

// Feuille A4 en 300 DPI (210 × 297 mm -> 11.8110236 px/mm -> 2480 × 3508 px)
export const A4_WIDTH_PX = 2480;
export const A4_HEIGHT_PX = 3508;
export const A4_CARDS_PER_PAGE = 8; // 2 colonnes × 4 lignes

export interface RenderedMemberCard {
  member: Member;
  memberNumber: string;
  safeFileBase: string;
  dataUrl: string;
  blob: Blob;
}

export interface RenderedA4Sheet {
  pageNumber: number;
  totalPages: number;
  cardCount: number;
  dataUrl: string;
  blob: Blob;
}

/** Formate "Membre depuis MM/AAAA" */
export function formatMemberSince(dateStr?: string | null): string {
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
  ctx.font = `bold ${minSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  let truncated = text;
  while (truncated.length > 2 && ctx.measureText(truncated + "…").width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return { size: minSize, text: truncated + "…" };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Impossible de charger l'image"));
    img.src = src;
  });
}

export function sanitizeFileSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
}

/**
 * Génère le QR Code HD (700 px, niveau H, marge 4 modules) du membre.
 */
export async function generateMemberQrDataUrl(member: Member): Promise<string> {
  const token = member.qr_token || member.id;
  return QRCode.toDataURL(token, {
    width: 700,
    margin: 4,
    color: {
      dark: "#000000",
      light: "#ffffff",
    },
    errorCorrectionLevel: "H",
  });
}

/**
 * Génère l'image PNG HD (2024 × 1276 px, 600 DPI, format CR80 85,6 × 54 mm) d'une carte membre VIP.
 */
export async function renderMemberCardHD(
  member: Member,
  precomputedQrDataUrl?: string,
  targetCanvas?: HTMLCanvasElement | null
): Promise<RenderedMemberCard | null> {
  try {
    if (typeof document !== "undefined" && document.fonts) {
      await document.fonts.ready;
    }
  } catch {
    // Ignorer si document.fonts est indisponible
  }

  const qrDataUrl = precomputedQrDataUrl || (await generateMemberQrDataUrl(member));
  const canvas = targetCanvas || document.createElement("canvas");
  canvas.width = CARD_WIDTH_PX;
  canvas.height = CARD_HEIGHT_PX;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Fond sombre épuré avec halo athlétique
  const bgGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH_PX, CARD_HEIGHT_PX);
  bgGrad.addColorStop(0, "#141619");
  bgGrad.addColorStop(0.55, "#0d0e11");
  bgGrad.addColorStop(1, "#070809");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CARD_WIDTH_PX, CARD_HEIGHT_PX);

  // Motif géométrique athlétique subtil en filigrane
  ctx.save();
  ctx.strokeStyle = "rgba(163, 230, 53, 0.035)";
  ctx.lineWidth = 28;
  for (let x = -400; x < CARD_WIDTH_PX + 600; x += 110) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x - 450, CARD_HEIGHT_PX);
    ctx.stroke();
  }
  ctx.restore();

  // Bordure extérieure sobre
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, CARD_WIDTH_PX - 6, CARD_HEIGHT_PX - 6);

  // Liseré supérieur sport lime + ambre
  const topBarGrad = ctx.createLinearGradient(0, 0, CARD_WIDTH_PX, 0);
  topBarGrad.addColorStop(0, "#a3e635");
  topBarGrad.addColorStop(0.7, "#84cc16");
  topBarGrad.addColorStop(1, "#f59e0b");
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(0, 0, CARD_WIDTH_PX, 16);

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

  const memberNumText = formatMemberNumber(member.member_number, member.id);
  const numBoxWidth = 340;
  const numBoxHeight = 90;
  const numX = CARD_WIDTH_PX - 100 - numBoxWidth;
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

  ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(100, 228);
  ctx.lineTo(CARD_WIDTH_PX - 100, 228);
  ctx.stroke();

  // ── COLONNE GAUCHE : PORTRAIT 320x320 + MÉTADONNÉES + NOM PLEINE LARGEUR ─
  const qrContainerSize = 660;
  const qrContainerX = CARD_WIDTH_PX - 100 - qrContainerSize;
  const qrContainerY = 285;
  const leftColumnWidth = qrContainerX - 100 - 74;

  const photoSize = 320;
  const photoX = 100;
  const photoY = 285;
  let drewPhoto = false;

  if (member.photo_url) {
    try {
      const photoImg = await loadImage(member.photo_url);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(photoX, photoY, photoSize, photoSize, 40);
      ctx.clip();
      ctx.drawImage(photoImg, photoX, photoY, photoSize, photoSize);
      ctx.restore();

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

  const metaX = photoX + photoSize + 44;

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

  ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
  ctx.font = "bold 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.fillText("TITULAIRE DE LA CARTE", 100, 695);

  const displayFullName = member.full_name.trim().toUpperCase();
  const fitted = fitText(ctx, displayFullName, leftColumnWidth, 74, 38);
  ctx.fillStyle = "#ffffff";
  ctx.font = `bold ${fitted.size}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  ctx.fillText(fitted.text, 100, 785);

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

  // ── SECTION DROITE : QR CODE SÉCURISÉ ───────────────────────────────
  const qrImage = await loadImage(qrDataUrl);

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

  ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
  ctx.font = "bold 23px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("SCANNER À L'ACCUEIL", qrContainerX + qrContainerSize / 2, qrContainerY + qrContainerSize + 52);
  ctx.textAlign = "left";

  // ── PIED DE CARTE ───────────────────────────────────────────────────
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(100, 1132);
  ctx.lineTo(CARD_WIDTH_PX - 100, 1132);
  ctx.stroke();

  ctx.fillStyle = "rgba(255, 255, 255, 0.58)";
  ctx.font = "500 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("Samba Fitness • Route nationale, face à la Mairie, Ndioum", 100, 1198);

  ctx.fillStyle = "#a3e635";
  ctx.font = "bold 26px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Tél : +221 78 957 35 53", CARD_WIDTH_PX - 100, 1198);
  ctx.textAlign = "left";

  const dataUrl = canvas.toDataURL("image/png");
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), "image/png")
  );
  if (!blob) return null;

  const slug = sanitizeFileSlug(member.full_name) || "MEMBRE";
  return {
    member,
    memberNumber: memberNumText,
    safeFileBase: `${memberNumText}_${slug}`,
    dataUrl,
    blob,
  };
}

/**
 * Dessine les repères de coupe (crop marks) fins autour d'une carte sur la planche A4.
 */
function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const offset = 10;
  const len = 26;
  ctx.save();
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;

  // Haut-gauche
  ctx.beginPath();
  ctx.moveTo(x - offset - len, y);
  ctx.lineTo(x - offset, y);
  ctx.moveTo(x, y - offset - len);
  ctx.lineTo(x, y - offset);
  // Haut-droite
  ctx.moveTo(x + w + offset, y);
  ctx.lineTo(x + w + offset + len, y);
  ctx.moveTo(x + w, y - offset - len);
  ctx.lineTo(x + w, y - offset);
  // Bas-gauche
  ctx.moveTo(x - offset - len, y + h);
  ctx.lineTo(x - offset, y + h);
  ctx.moveTo(x, y + h + offset);
  ctx.lineTo(x, y + h + offset + len);
  // Bas-droite
  ctx.moveTo(x + w + offset, y + h);
  ctx.lineTo(x + w + offset + len, y + h);
  ctx.moveTo(x + w, y + h + offset);
  ctx.lineTo(x + w, y + h + offset + len);
  ctx.stroke();
  ctx.restore();
}

/**
 * Génère des planches A4 300 DPI (2480 × 3508 px = 210 × 297 mm) contenant jusqu'à 8 cartes
 * chacune à la dimension exacte ISO CR80 (85,6 × 54 mm = 1011 × 638 px à 300 DPI), avec traits de découpe.
 */
export async function renderA4SheetsHD(
  cards: RenderedMemberCard[]
): Promise<RenderedA4Sheet[]> {
  if (cards.length === 0) return [];

  const pxPerMm = A4_WIDTH_PX / 210; // 11.8095238 px/mm
  const cardW = Math.round(85.6 * pxPerMm); // 1011 px = 85.6 mm exact
  const cardH = Math.round(54.0 * pxPerMm); // 638 px = 54.0 mm exact
  const gapX = Math.round(12 * pxPerMm); // 12 mm entre les 2 colonnes
  const gapY = Math.round(10 * pxPerMm); // 10 mm entre les 4 lignes
  const startX = Math.round((A4_WIDTH_PX - (cardW * 2 + gapX)) / 2);
  const startY = Math.round(24 * pxPerMm); // 24 mm depuis le haut

  const totalPages = Math.ceil(cards.length / A4_CARDS_PER_PAGE);
  const sheets: RenderedA4Sheet[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageCards = cards.slice(
      pageIdx * A4_CARDS_PER_PAGE,
      (pageIdx + 1) * A4_CARDS_PER_PAGE
    );

    const canvas = document.createElement("canvas");
    canvas.width = A4_WIDTH_PX;
    canvas.height = A4_HEIGHT_PX;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    // Fond blanc pur (économise l'encre de l'imprimante autour des cartes)
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, A4_WIDTH_PX, A4_HEIGHT_PX);

    // En-tête technique discret en haut de la feuille A4
    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 30px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(
      `SAMBA FITNESS NDIOUM — PLANCHE DE CARTES MEMBRES (Page ${pageIdx + 1}/${totalPages})`,
      startX,
      135
    );
    ctx.fillStyle = "#475569";
    ctx.font = "500 22px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(
      "IMPORTANT : Imprimer sur A4 à l'échelle 100 % (Taille réelle, sans ajuster à la page) • Format découpe : 85,6 × 54 mm (CR80)",
      startX,
      178
    );

    for (let i = 0; i < pageCards.length; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);

      drawCropMarks(ctx, x, y, cardW, cardH);

      const img = await loadImage(pageCards[i].dataUrl);
      ctx.drawImage(img, x, y, cardW, cardH);

      // Légende discrète sous le trait de coupe pour identifier facilement la carte
      ctx.fillStyle = "#64748b";
      ctx.font = "600 18px 'Courier New', monospace";
      ctx.fillText(
        `${pageCards[i].memberNumber} — ${pageCards[i].member.full_name}`,
        x + 8,
        y + cardH + 34
      );
    }

    // Règle témoin de contrôle de 50 mm en bas de page pour vérifier l'échelle d'impression
    const rulerMm = 50;
    const rulerPx = Math.round(rulerMm * pxPerMm);
    const rulerY = A4_HEIGHT_PX - 110;
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, rulerY);
    ctx.lineTo(startX + rulerPx, rulerY);
    ctx.moveTo(startX, rulerY - 12);
    ctx.lineTo(startX, rulerY + 12);
    ctx.moveTo(startX + rulerPx, rulerY - 12);
    ctx.lineTo(startX + rulerPx, rulerY + 12);
    ctx.stroke();

    ctx.fillStyle = "#475569";
    ctx.font = "600 20px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
    ctx.fillText(
      "Règle témoin = 5,0 cm exacts (si elle mesure 5 cm sur le papier, vos cartes font exactement 85,6 × 54 mm)",
      startX + rulerPx + 24,
      rulerY + 7
    );

    const dataUrl = canvas.toDataURL("image/png");
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );
    if (!blob) continue;

    sheets.push({
      pageNumber: pageIdx + 1,
      totalPages,
      cardCount: pageCards.length,
      dataUrl,
      blob,
    });
  }

  return sheets;
}

// ── GÉNÉRATEUR ZIP STANDARD (STORE / CRC32) SANS DÉPENDANCE EXTERNE ─────────

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  path: string;
  data: Uint8Array;
}

/**
 * Construit une archive .ZIP standard (méthode STORE 0, UTF-8) directement dans le navigateur.
 */
export function createStandardZipBlob(entries: ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const data = entry.data;
    const crc = computeCrc32(data);

    // Local File Header (30 octets + nom)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Signature PK\x03\x04
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // Bit 11 = UTF-8 filename
    lv.setUint16(8, 0, true); // Compression 0 = STORE (PNG déjà compressé)
    lv.setUint16(10, 0, true); // Mod time
    lv.setUint16(12, 0x5921, true); // Mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 octets + nom)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Signature PK\x01\x02
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8
    cv.setUint16(10, 0, true); // STORE
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5921, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory PK\x05\x06
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLength = offset + centralSize + endRecord.length;
  const archive = new Uint8Array(totalLength);
  let cursor = 0;
  for (const part of localParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    archive.set(part, cursor);
    cursor += part.length;
  }
  archive.set(endRecord, cursor);

  return new Blob([archive], {
    type: "application/zip",
  });
}

export function buildPrinterInstructionsText(cards: RenderedMemberCard[]): string {
  const dateStr = new Date().toLocaleDateString("fr-FR");
  const lines = [
    "======================================================================",
    "BON DE TIRAGE — CARTES MEMBRES OFFICIELLES SAMBA FITNESS NDIOUM",
    "======================================================================",
    `Date du lot        : ${dateStr}`,
    `Client             : SAMBA FITNESS (Route nationale, face Mairie, Ndioum)`,
    `Contact validation : +221 78 957 35 53 / sambafitness5@gmail.com`,
    `Nombre de cartes   : ${cards.length} exemplaire(s) (1 exemplaire par fichier)`,
    "",
    "----------------------------------------------------------------------",
    "1. SI VOUS IMPRIMEZ SUR IMPRIMANTE À BADGES PVC (EVOLIS, ZEBRA, FARGO)",
    "----------------------------------------------------------------------",
    "- Utilisez le dossier : cartes-pvc-unitaires-600dpi/",
    "- Support             : Carte PVC blanche standard ISO CR80 (85,6 × 54 mm, ép. 0,76 mm)",
    "- Résolution fournie  : 2024 × 1276 px (600 DPI exact, ratio CR80)",
    "- Impression          : Recto couleur bord à bord (Échelle 100 %)",
    "",
    "----------------------------------------------------------------------",
    "2. SI VOUS IMPRIMEZ SUR PLANCHES A4 (BRISTOL / PAPIER PHOTO + PLASTIFICATION)",
    "----------------------------------------------------------------------",
    "- Utilisez le dossier : planches-A4-decoupe-300dpi/",
    "- Format page         : A4 Portrait (210 × 297 mm, 300 DPI)",
    "- Réglage OBLIGATOIRE : Échelle 100 % / Taille réelle (NE PAS ajuster aux marges)",
    "- Contrôle qualité    : Vérifiez que la règle témoin en bas de feuille mesure exactement 5,0 cm.",
    "- Finition            : Découper suivant les traits de coupe gris (85,6 × 54 mm) puis plastifier.",
    "",
    "----------------------------------------------------------------------",
    "LISTE DES CARTES DU LOT :",
    "----------------------------------------------------------------------",
    ...cards.map(
      (c, idx) =>
        `${String(idx + 1).padStart(2, "0")}. ${c.memberNumber} — ${c.member.full_name} (${c.safeFileBase}.png)`
    ),
    "======================================================================",
  ];
  return lines.join("\r\n");
}

export async function buildPrinterZipPackage(
  cards: RenderedMemberCard[],
  sheets: RenderedA4Sheet[]
): Promise<Blob> {
  const encoder = new TextEncoder();
  const entries: ZipEntryInput[] = [
    {
      path: "LISEZ-MOI-IMPRIMEUR.txt",
      data: encoder.encode(buildPrinterInstructionsText(cards)),
    },
  ];

  for (const card of cards) {
    const buf = await card.blob.arrayBuffer();
    entries.push({
      path: `cartes-pvc-unitaires-600dpi/${card.safeFileBase}.png`,
      data: new Uint8Array(buf),
    });
  }

  for (const sheet of sheets) {
    const buf = await sheet.blob.arrayBuffer();
    entries.push({
      path: `planches-A4-decoupe-300dpi/planche-A4-page-${sheet.pageNumber}-sur-${sheet.totalPages}.png`,
      data: new Uint8Array(buf),
    });
  }

  return createStandardZipBlob(entries);
}

/**
 * Ouvre une fenêtre d'impression propre calibrée au millimètre près :
 * - soit en planches A4 (jusqu'à 8 cartes 85,6 × 54 mm par page A4 avec traits de coupe)
 * - soit en format badge PVC direct (85,6 × 54 mm sans marge)
 */
export function openCalibratedPrintWindow(options: {
  mode: "a4" | "pvc";
  imageUrls: string[];
  title: string;
}): boolean {
  if (typeof window === "undefined" || options.imageUrls.length === 0) return false;

  const printWin = window.open("", "_blank", "width=960,height=800");
  if (!printWin) return false;

  const isA4 = options.mode === "a4";
  const pageCss = isA4
    ? `@page { size: A4 portrait; margin: 0; }
       html, body { margin: 0; padding: 0; background: #ffffff; }
       .page { width: 210mm; height: 297mm; page-break-after: always; display: flex; align-items: center; justify-content: center; overflow: hidden; }
       .page:last-child { page-break-after: auto; }
       .page img { width: 210mm; height: 297mm; object-fit: contain; display: block; }`
    : `@page { size: 85.6mm 54mm; margin: 0; }
       html, body { margin: 0; padding: 0; background: #000000; }
       .page { width: 85.6mm; height: 54mm; page-break-after: always; overflow: hidden; }
       .page:last-child { page-break-after: auto; }
       .page img { width: 85.6mm; height: 54mm; object-fit: cover; display: block; }`;

  const pagesHtml = options.imageUrls
    .map(
      (url, idx) =>
        `<div class="page"><img src="${url}" alt="Page ${idx + 1}" /></div>`
    )
    .join("");

  printWin.document.open();
  printWin.document.write(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${options.title}</title>
  <style>
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    ${pageCss}
  </style>
</head>
<body>
  ${pagesHtml}
  <script>
    (function() {
      var imgs = Array.prototype.slice.call(document.images);
      var loaded = 0;
      function check() {
        loaded++;
        if (loaded >= imgs.length) {
          setTimeout(function() {
            window.focus();
            window.print();
          }, 200);
        }
      }
      if (imgs.length === 0) {
        window.print();
      } else {
        imgs.forEach(function(img) {
          if (img.complete) check();
          else {
            img.onload = check;
            img.onerror = check;
          }
        });
      }
    })();
  </script>
</body>
</html>`);
  printWin.document.close();
  return true;
}
