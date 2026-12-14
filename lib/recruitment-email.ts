import { logger } from "@/lib/logger";
import type { Candidate } from "@/lib/candidates-store";

const DEFAULT_RECIPIENT = "sambafitness5@gmail.com";
const DEFAULT_SENDER = "recrutementsambafitness@gmail.com";

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function extractBase64Attachment(
  cvUrl?: string | null,
  cvFilename?: string | null
): { filename: string; base64Content: string; mimeType: string } | null {
  if (!cvUrl || !cvUrl.startsWith("data:")) return null;
  const match = cvUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return {
    mimeType: match[1],
    base64Content: match[2],
    filename: cvFilename || "cv_candidat.pdf",
  };
}

export interface EmailDeliveryResult {
  sent: boolean;
  provider?: "brevo" | "resend";
  to: string;
  error?: string;
}

/**
 * Envoie une notification email automatique (avec CV en pièce jointe) vers sambafitness5@gmail.com
 * dès qu'une candidature est soumise, si BREVO_API_KEY ou RESEND_API_KEY est configurée.
 */
export async function sendCandidateNotificationEmail(
  candidate: Candidate
): Promise<EmailDeliveryResult> {
  const toEmail = process.env.RECRUITMENT_TO_EMAIL?.trim() || DEFAULT_RECIPIENT;
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (!brevoKey && !resendKey) {
    return {
      sent: false,
      to: toEmail,
      error: "Aucune clé BREVO_API_KEY ou RESEND_API_KEY n'est détectée sur le serveur (vérifiez Vercel > Environment Variables et redéployez).",
    };
  }

  const subject = `[Candidature Samba Fitness] ${candidate.position_label} — ${candidate.full_name}`;
  const attachment = extractBase64Attachment(candidate.cv_url, candidate.cv_filename);
  const cleanWa = (candidate.whatsapp || candidate.phone).replace(/[^0-9]/g, "");
  const waHref = cleanWa.startsWith("221") ? `https://wa.me/${cleanWa}` : `https://wa.me/221${cleanWa}`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; background: #0f0f12; color: #f4f4f5; padding: 28px; border-radius: 16px; border: 1px solid #27272a;">
      <div style="border-bottom: 1px solid #27272a; padding-bottom: 16px; margin-bottom: 20px;">
        <span style="display: inline-block; background: #a3e635; color: #09090b; font-weight: 900; font-size: 11px; padding: 4px 10px; border-radius: 999px; text-transform: uppercase;">
          Nouvelle Candidature • Samba Fitness Ndioum
        </span>
        <h2 style="margin: 12px 0 4px; color: #ffffff; font-size: 22px;">
          ${escapeHtml(candidate.full_name)} — ${escapeHtml(candidate.position_label)}
        </h2>
        <p style="margin: 0; color: #a1a1aa; font-size: 13px;">
          Reçue le ${new Date(candidate.created_at).toLocaleString("fr-FR")}
        </p>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa; width: 150px;">Poste visé :</td>
          <td style="padding: 8px 0; color: #bef264; font-weight: bold;">${escapeHtml(candidate.position_label)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">Téléphone :</td>
          <td style="padding: 8px 0; color: #ffffff; font-weight: bold;">${escapeHtml(candidate.phone)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">WhatsApp :</td>
          <td style="padding: 8px 0;"><a href="${waHref}" style="color: #34d399; font-weight: bold;">${escapeHtml(candidate.whatsapp || candidate.phone)} (Ouvrir WhatsApp)</a></td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">Email candidat :</td>
          <td style="padding: 8px 0; color: #ffffff;">${escapeHtml(candidate.email || "Non renseigné")}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">Ville / Quartier :</td>
          <td style="padding: 8px 0; color: #ffffff;">${escapeHtml(candidate.city)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">Expérience :</td>
          <td style="padding: 8px 0; color: #ffffff;">${escapeHtml(candidate.experience)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">Disponibilité :</td>
          <td style="padding: 8px 0; color: #ffffff;">${escapeHtml(candidate.availability)}</td>
        </tr>
        <tr>
          <td style="padding: 8px 0; color: #a1a1aa;">CV joint :</td>
          <td style="padding: 8px 0; color: #fcd34d; font-weight: bold;">
            ${attachment ? `Oui (${escapeHtml(attachment.filename)} en pièce jointe)` : "Aucun fichier joint"}
          </td>
        </tr>
      </table>

      ${
        candidate.message
          ? `<div style="margin-top: 18px; padding: 14px; background: #18181b; border-radius: 10px; border: 1px solid #27272a;">
              <p style="margin: 0 0 6px; font-size: 12px; color: #a1a1aa; text-transform: uppercase; font-weight: bold;">Motivation / Message :</p>
              <p style="margin: 0; font-size: 14px; line-height: 1.5; color: #e4e4e7; white-space: pre-wrap;">${escapeHtml(candidate.message)}</p>
            </div>`
          : ""
      }
    </div>
  `;

  try {
    // Priorité 1 : Brevo (fonctionne sans nom de domaine vers n'importe quel destinataire, ex: sambafitness5@gmail.com)
    if (brevoKey) {
      const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || DEFAULT_SENDER;
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name: "SAMBA FITNESS Recrutement", email: senderEmail },
          to: [{ email: toEmail, name: "SAMBA FITNESS" }],
          ...(candidate.email ? { replyTo: { email: candidate.email, name: candidate.full_name } } : {}),
          subject,
          htmlContent,
          ...(attachment
            ? {
                attachment: [
                  {
                    name: attachment.filename,
                    content: attachment.base64Content,
                  },
                ],
              }
            : {}),
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        logger.warn({ status: res.status, errBody }, "Échec envoi email candidature via Brevo");
        return {
          sent: false,
          provider: "brevo",
          to: toEmail,
          error: `Brevo (${res.status}) : ${errBody.slice(0, 220)}`,
        };
      }
      return { sent: true, provider: "brevo", to: toEmail };
    }

    // Priorité 2 : Resend
    if (resendKey) {
      const fromAddress =
        process.env.RESEND_FROM_EMAIL?.trim() || "SAMBA FITNESS Recrutement <onboarding@resend.dev>";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [toEmail],
          ...(candidate.email ? { reply_to: candidate.email } : {}),
          subject,
          html: htmlContent,
          ...(attachment
            ? {
                attachments: [
                  {
                    filename: attachment.filename,
                    content: attachment.base64Content,
                  },
                ],
              }
            : {}),
        }),
      });

      if (!res.ok) {
        const errBody = await res.text();
        logger.warn({ status: res.status, errBody }, "Échec envoi email candidature via Resend");
        return {
          sent: false,
          provider: "resend",
          to: toEmail,
          error: `Resend (${res.status}) : ${errBody.slice(0, 220)}`,
        };
      }
      return { sent: true, provider: "resend", to: toEmail };
    }

    return { sent: false, to: toEmail, error: "Aucun fournisseur email actif." };
  } catch (err) {
    logger.warn({ err }, "Erreur lors de l'envoi de la notification email candidature");
    return {
      sent: false,
      to: toEmail,
      error: err instanceof Error ? err.message : "Erreur réseau lors de l'envoi email.",
    };
  }
}

/**
 * Envoie un accusé de réception professionnel au candidat s'il a renseigné son adresse email
 * et que BREVO_API_KEY est configurée.
 */
export async function sendCandidateConfirmationEmail(candidate: Candidate): Promise<boolean> {
  const candidateEmail = candidate.email?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();

  if (!candidateEmail || !brevoKey) {
    return false;
  }

  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim() || DEFAULT_SENDER;
  const replyToEmail = process.env.RECRUITMENT_TO_EMAIL?.trim() || DEFAULT_RECIPIENT;
  const subject = `Accusé de réception — Candidature ${candidate.position_label} (SAMBA FITNESS)`;

  const htmlContent = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0f0f12; color: #f4f4f5; padding: 30px; border-radius: 16px; border: 1px solid #27272a;">
      <div style="border-bottom: 1px solid #27272a; padding-bottom: 16px; margin-bottom: 22px;">
        <div style="font-size: 22px; font-weight: 900; letter-spacing: 1px;">
          <span style="color: #ffffff;">SAMBA</span>
          <span style="color: #a3e635;">FITNESS</span>
        </div>
        <p style="margin: 4px 0 0; color: #a1a1aa; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">
          Salle de sport • Ndioum, Sénégal
        </p>
      </div>

      <h2 style="margin: 0 0 14px; color: #ffffff; font-size: 20px;">
        Bonjour ${escapeHtml(candidate.full_name)},
      </h2>

      <p style="margin: 0 0 14px; color: #e4e4e7; font-size: 14px; line-height: 1.6;">
        Nous vous confirmons la bonne réception de votre candidature pour le poste de
        <strong style="color: #bef264;">${escapeHtml(candidate.position_label)}</strong>
        au sein de <strong>SAMBA FITNESS Ndioum</strong>.
      </p>

      <div style="margin: 20px 0; padding: 16px; background: #18181b; border-radius: 12px; border: 1px solid #27272a; font-size: 13px; color: #d4d4d8;">
        <p style="margin: 0 0 6px;"><strong>Récapitulatif de votre dossier :</strong></p>
        <p style="margin: 4px 0;">• Poste visé : <strong style="color: #bef264;">${escapeHtml(candidate.position_label)}</strong></p>
        <p style="margin: 4px 0;">• Téléphone de contact : <strong>${escapeHtml(candidate.phone)}</strong></p>
        <p style="margin: 4px 0;">• Disponibilité : ${escapeHtml(candidate.availability)}</p>
        <p style="margin: 4px 0;">• CV joint : ${
          candidate.cv_filename
            ? `<strong style="color: #a3e635;">Oui (${escapeHtml(candidate.cv_filename)})</strong>`
            : "Non joint"
        }</p>
      </div>

      <p style="margin: 0 0 16px; color: #d4d4d8; font-size: 14px; line-height: 1.6;">
        Notre équipe examine attentivement chaque dossier reçu pendant la campagne (du 1er au 20 décembre 2026). Si votre profil est présélectionné pour un entretien, nous vous recontacterons directement par téléphone ou WhatsApp.
      </p>

      <p style="margin: 0; color: #e4e4e7; font-size: 14px;">
        Merci pour l'intérêt que vous portez à <strong>SAMBA FITNESS</strong> !
      </p>

      <div style="margin-top: 26px; padding-top: 16px; border-top: 1px solid #27272a; font-size: 12px; color: #a1a1aa; line-height: 1.5;">
        <strong>SAMBA FITNESS Ndioum</strong><br />
        Route nationale, en face de la mairie • Ndioum, Sénégal<br />
        Tél / WhatsApp : +221 78 957 35 53 • Email : ${escapeHtml(replyToEmail)}
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: "SAMBA FITNESS Ndioum", email: senderEmail },
        to: [{ email: candidateEmail, name: candidate.full_name }],
        replyTo: { email: replyToEmail, name: "SAMBA FITNESS" },
        subject,
        htmlContent,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text();
      logger.warn({ status: res.status, errBody }, "Échec envoi accusé de réception candidat via Brevo");
      return false;
    }
    return true;
  } catch (err) {
    logger.warn({ err }, "Erreur lors de l'envoi de l'accusé de réception au candidat");
    return false;
  }
}
