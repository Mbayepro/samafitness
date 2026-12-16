"use server";

import { revalidatePath } from "next/cache";
import { AdminAuthError, requireAdmin } from "@/lib/auth/admin";
import { getLeads, deleteLead } from "@/lib/leads-store";
import { getCandidates, deleteCandidate } from "@/lib/candidates-store";
import { getMembers } from "@/lib/gym-store";
import { updateSiteContent, type SiteContentType } from "@/lib/content-store";
import { logger } from "@/lib/logger";

export type CdpActionResult<T = object> =
  | ({ success: true } & T)
  | { success: false; error: string };

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  // Garder les 9 derniers chiffres sénégalais (ex: 771234567) pour matcher +221 77... et 77...
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

/**
 * Purge conforme à l'Article 35 de la Loi n° 2008-12 :
 * - Prospects non inscrits de plus de 12 mois
 * - Candidatures non retenues (+ CV stockés) de plus de 6 mois
 */
export async function purgeExpiredPersonalDataAction(): Promise<
  CdpActionResult<{ deletedLeadsCount: number; deletedCandidatesCount: number }>
> {
  try {
    await requireAdmin("super_admin");

    const nowMs = Date.now();
    const twelveMonthsMs = 365 * 24 * 60 * 60 * 1000;
    const sixMonthsMs = 183 * 24 * 60 * 60 * 1000;

    const [leads, candidates] = await Promise.all([getLeads(), getCandidates()]);

    const expiredLeads = leads.filter((l) => {
      if (l.status === "inscrit") return false;
      const createdMs = Date.parse(l.created_at);
      return Number.isFinite(createdMs) && nowMs - createdMs > twelveMonthsMs;
    });

    const expiredCandidates = candidates.filter((c) => {
      if (c.status === "retenu") return false;
      const createdMs = Date.parse(c.created_at);
      return Number.isFinite(createdMs) && nowMs - createdMs > sixMonthsMs;
    });

    for (const lead of expiredLeads) {
      await deleteLead(lead.id);
    }

    for (const cand of expiredCandidates) {
      await deleteCandidate(cand.id);
    }

    logger.info(
      {
        deletedLeadsCount: expiredLeads.length,
        deletedCandidatesCount: expiredCandidates.length,
      },
      "Purge de conformité CDP exécutée"
    );

    revalidatePath("/admin");
    return {
      success: true,
      deletedLeadsCount: expiredLeads.length,
      deletedCandidatesCount: expiredCandidates.length,
    };
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return { success: false, error: err.message };
    }
    logger.error({ err }, "Erreur purge CDP");
    return { success: false, error: "Impossible d'exécuter la purge CDP." };
  }
}

/**
 * Exercice du droit d'opposition / suppression (Articles 62 à 69 de la Loi n° 2008-12) :
 * Supprime en 1 clic tous les dossiers prospects et candidatures (+ CV) liés à un numéro ou email,
 * et signale si une fiche adhérent active/archivée correspond afin que le gérant puisse la traiter.
 */
export async function erasePersonDataAction(query: string): Promise<
  CdpActionResult<{
    deletedLeads: number;
    deletedCandidates: number;
    matchedMemberNames: string[];
  }>
> {
  try {
    await requireAdmin("super_admin");
    const raw = (query || "").trim();
    if (raw.length < 5) {
      return {
        success: false,
        error: "Veuillez saisir un numéro de téléphone ou une adresse email valide.",
      };
    }

    const isEmail = raw.includes("@");
    const targetEmail = raw.toLowerCase();
    const targetPhone = normalizePhoneDigits(raw);

    if (!isEmail && targetPhone.length < 7) {
      return {
        success: false,
        error: "Numéro de téléphone trop court pour lancer une recherche.",
      };
    }

    const [leads, candidates, members] = await Promise.all([
      getLeads(),
      getCandidates(),
      getMembers(),
    ]);

    const matchingLeads = leads.filter(
      (l) => !isEmail && normalizePhoneDigits(l.phone) === targetPhone
    );

    const matchingCandidates = candidates.filter((c) => {
      if (isEmail) {
        return c.email?.trim().toLowerCase() === targetEmail;
      }
      return (
        normalizePhoneDigits(c.phone) === targetPhone ||
        (c.whatsapp ? normalizePhoneDigits(c.whatsapp) === targetPhone : false)
      );
    });

    const matchedMembers = members.filter(
      (m) => !isEmail && normalizePhoneDigits(m.phone) === targetPhone
    );

    for (const l of matchingLeads) {
      await deleteLead(l.id);
    }
    for (const c of matchingCandidates) {
      await deleteCandidate(c.id);
    }

    revalidatePath("/admin");
    return {
      success: true,
      deletedLeads: matchingLeads.length,
      deletedCandidates: matchingCandidates.length,
      matchedMemberNames: matchedMembers.map((m) => m.full_name),
    };
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return { success: false, error: err.message };
    }
    logger.error({ err }, "Erreur effacement données personne CDP");
    return { success: false, error: "Erreur lors du traitement de la demande d'effacement." };
  }
}

/**
 * Enregistre le numéro officiel de récépissé délivré par la CDP pour l'afficher sur le site.
 */
export async function saveCdpReceiptAction(data: {
  cdpReceiptNumber: string;
  cdpDeclarationStatus: string;
}): Promise<CdpActionResult<{ content: SiteContentType }>> {
  try {
    await requireAdmin("super_admin");
    const content = await updateSiteContent({
      legal: {
        cdpReceiptNumber: (data.cdpReceiptNumber || "").trim(),
        cdpDeclarationStatus:
          (data.cdpDeclarationStatus || "").trim() ||
          "Dossier de déclaration préparé conformément à la Loi n° 2008-12 (CDP Sénégal)",
      },
    });
    revalidatePath("/");
    revalidatePath("/confidentialite");
    revalidatePath("/mentions-legales");
    revalidatePath("/admin");
    return { success: true, content };
  } catch (err) {
    if (err instanceof AdminAuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Impossible d'enregistrer le récépissé CDP." };
  }
}
