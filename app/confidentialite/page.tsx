import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, Shield, Lock, Clock, UserCheck, Cookie, Mail } from "lucide-react";
import { getSiteContent } from "@/lib/content-store";
import { SiteProvider } from "@/lib/site-context";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Politique de Confidentialité & Données Personnelles | SAMBA FITNESS Ndioum",
  description:
    "Politique de confidentialité et de protection des données à caractère personnel de SAMBA FITNESS Ndioum, conforme à la Loi sénégalaise n° 2008-12 du 25 janvier 2008 (CDP).",
};

export const instant = false;

export default async function ConfidentialitePage() {
  await connection();
  const content = await getSiteContent();

  return (
    <SiteProvider content={content}>
      <main className="min-h-screen bg-[#080808] text-white selection:bg-lime-400 selection:text-black">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
            <Link
              href="/"
              className="flex items-center gap-2 text-xs font-bold text-white/75 transition hover:text-lime-400"
            >
              <ArrowLeft size={16} />
              <span>Retour à l&apos;accueil</span>
            </Link>

            <Link href="/" className="flex items-center gap-1">
              <span className="font-sport text-2xl tracking-wider text-white">
                {content.brand.shortName}
              </span>
              <span className="font-sport text-2xl tracking-wider text-lime-400">
                {content.brand.accentName}
              </span>
            </Link>
          </div>
        </header>

        <div className="mx-auto max-w-4xl px-6 py-16 sm:py-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-lime-400/30 bg-lime-400/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-lime-400">
            <Shield size={13} />
            <span>Protection des données • Loi n° 2008-12 (Sénégal)</span>
          </div>

          <h1 className="font-sport mt-5 text-4xl uppercase tracking-wider text-white sm:text-6xl">
            Politique de Confidentialité
          </h1>

          <p className="mt-4 text-sm leading-relaxed text-white/65 sm:text-base">
            <strong className="text-white">{content.brand.name}</strong> attache une importance
            primordiale à la confidentialité et à la sécurité de vos informations personnelles, dans
            le strict respect de la{" "}
            <strong className="text-white">
              Loi sénégalaise n° 2008-12 du 25 janvier 2008 portant sur la Protection des données à
              caractère personnel
            </strong>{" "}
            et des recommandations de la{" "}
            <strong className="text-white">
              Commission de Protection des Données Personnelles (CDP)
            </strong>
            .
          </p>

          <div className="mt-12 space-y-8">
            {/* 1. Responsable du traitement & Déclaration CDP */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <h2 className="text-lg font-black uppercase tracking-wide text-white">
                1. Responsable du traitement &amp; Formalités CDP
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Le responsable du traitement des données collectées est{" "}
                <strong className="text-white">{content.brand.name}</strong>, représenté par Samba
                Diop, situé sur la {content.contact.address} à {content.contact.city} (Sénégal).
                Contact :{" "}
                <a href={`mailto:${content.contact.email}`} className="text-lime-400 hover:underline">
                  {content.contact.email}
                </a>{" "}
                • Tél :{" "}
                <a href={`tel:${content.contact.phoneTel}`} className="text-lime-400 hover:underline">
                  {content.contact.phone}
                </a>
                .
              </p>
              <div className="mt-4 rounded-xl border border-lime-400/25 bg-lime-400/5 px-4 py-3 text-xs text-white/80">
                <strong className="text-lime-300">Statut déclaratif CDP (Sénégal) :</strong>{" "}
                {content.legal?.cdpReceiptNumber
                  ? `Traitement déclaré auprès de la Commission de Protection des Données Personnelles — Récépissé N° ${content.legal.cdpReceiptNumber}.`
                  : content.legal?.cdpDeclarationStatus ||
                    "Traitement encadré conformément à la Loi n° 2008-12 auprès de la CDP (www.cdp.sn)."}
              </div>
            </section>

            {/* 2. Données collectées et finalités */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <UserCheck size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  2. Données collectées &amp; Finalités strictes
                </h2>
              </div>
              <div className="mt-4 space-y-4 text-sm leading-relaxed text-white/75">
                <div>
                  <h3 className="font-bold text-white">
                    a) Demandes d&apos;information et de pré-inscription sur le site
                  </h3>
                  <p className="mt-1">
                    Données : nom complet, numéro de téléphone et message facultatif. Finalité :
                    répondre à votre demande, vous communiquer nos formules et faciliter votre accueil
                    au club. Base légale : votre démarche volontaire et votre consentement.
                  </p>
                </div>

                <div>
                  <h3 className="font-bold text-white">
                    b) Gestion des adhérents, accès par carte QR et paiements au club
                  </h3>
                  <p className="mt-1">
                    Données : nom, téléphone, formule souscrite, dates de validité, historique des
                    règlements (montant, mode Espèces / Wave / Orange Money) et pointages de présence
                    via un jeton QR opaque aléatoire (<code className="text-lime-300">sfc_...</code>)
                    ne contenant aucune donnée personnelle en clair.{" "}
                    <strong className="text-white">
                      Aucune donnée de carte bancaire ni code secret Mobile Money n&apos;est jamais
                      demandé ou stocké sur ce site.
                    </strong>
                  </p>
                </div>

                <div>
                  <h3 className="font-bold text-white">
                    c) Campagnes de recrutement (/recrutement)
                  </h3>
                  <p className="mt-1">
                    Données : nom complet, téléphone / WhatsApp, adresse email (facultative),
                    ville/quartier, niveau d&apos;expérience, disponibilité, lettre/message de
                    motivation et Curriculum Vitae (CV). Finalité exclusive : examen de votre
                    candidature et prise de contact pour un éventuel entretien d&apos;embauche au sein
                    de {content.brand.name}. Base légale : votre consentement explicite lors de la
                    soumission du dossier.
                  </p>
                </div>
                <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/5 px-3 py-2 text-xs text-amber-200/90">
                  <strong>Principe d&apos;exclusion des données sensibles (Article 20 de la Loi n° 2008-12) :</strong>{" "}
                  {content.brand.name} ne collecte ni n&apos;enregistre aucune donnée médicale, de santé, biométrique ou relative aux opinions personnelles.
                </p>
              </div>
            </section>

            {/* 3. Durée de conservation */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Clock size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  3. Durées de conservation
                </h2>
              </div>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-white/75">
                <li>
                  <strong className="text-white">Demandes de contact sans suite :</strong> conservées
                  au maximum <strong>12 mois</strong> à compter du dernier échange.
                </li>
                <li>
                  <strong className="text-white">Dossiers de candidature et CV non retenus :</strong>{" "}
                  conservés au maximum <strong>6 mois</strong> après la clôture de la campagne de
                  recrutement, puis supprimés (ou supprimés immédiatement sur simple demande du
                  candidat).
                </li>
                <li>
                  <strong className="text-white">Fiches membres et historique de caisse :</strong>{" "}
                  conservés pendant la durée de l&apos;adhésion, puis archivés selon les délais
                  légaux et comptables applicables au Sénégal.
                </li>
              </ul>
            </section>

            {/* 4. Confidentialité, destinataires et sécurité */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Lock size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  4. Destinataires &amp; Mesures de sécurité
                </h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/75">
                Vos données sont <strong className="text-white">strictement réservées</strong> au
                personnel habilité de {content.brand.name} (direction et accueil).{" "}
                <strong className="text-white">
                  Nous ne vendons, ne louons et ne cédons jamais vos données personnelles à des tiers
                </strong>{" "}
                à des fins commerciales ou publicitaires.
              </p>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Nous mettons en œuvre des mesures techniques strictes : chiffrement intégral des
                communications (HTTPS/TLS), authentification administrateur vérifiée sur liste
                blanche, politiques de sécurité par ligne (Row-Level Security PostgreSQL), limitation
                anti-abus (rate limiting) et protection des fichiers CV contre tout accès public non
                autorisé.
              </p>
            </section>

            {/* 4bis. Hébergement & Transferts techniques hors du Sénégal (Art. 49 à 51) */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <h2 className="text-lg font-black uppercase tracking-wide text-white">
                5. Hébergement Cloud &amp; Flux techniques transfrontaliers (Art. 49 à 51)
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Pour garantir la disponibilité, la sauvegarde et la sécurité cryptographique du
                service, l&apos;infrastructure technique repose sur des sous-traitants cloud
                spécialisés situés hors du Sénégal, soumis à des engagements contractuels stricts de
                confidentialité et de sécurité (conformes aux standards internationaux ISO 27001 /
                SOC 2 et RGPD européen) :
              </p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-white/75">
                <li>
                  <strong className="text-white">Vercel Inc.</strong> : hébergement applicatif web
                  sécurisé et pare-feu HTTPS/TLS.
                </li>
                <li>
                  <strong className="text-white">Supabase Inc.</strong> : hébergement chiffré de la
                  base de données PostgreSQL et du stockage privé des fichiers CV.
                </li>
                <li>
                  <strong className="text-white">Brevo (Sendinblue SAS — France / Union Européenne)</strong>{" "}
                  : acheminement sécurisé des notifications transactionnelles par email lors des
                  candidatures.
                </li>
              </ul>
            </section>

            {/* 6. Cookies */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Cookie size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  6. Cookies &amp; Traceurs
                </h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/75">
                Ce site n&apos;utilise{" "}
                <strong className="text-white">
                  aucun cookie publicitaire ni traceur de profilage commercial
                </strong>
                . Seuls des cookies techniques strictement nécessaires au fonctionnement sécurisé de
                la session administrateur sont utilisés lors de la connexion à l&apos;espace de
                gestion interne.
              </p>
            </section>

            {/* 6. Droits des utilisateurs (Loi 2008-12 / CDP) */}
            <section className="rounded-2xl border border-lime-400/30 bg-lime-400/5 p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Mail size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  7. Vos droits (Accès, Rectification, Opposition, Suppression)
                </h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/80">
                Conformément aux articles 58 et suivants de la{" "}
                <strong className="text-white">Loi n° 2008-12 du 25 janvier 2008</strong>, vous
                disposez à tout moment d&apos;un droit d&apos;accès, d&apos;information, de
                rectification, d&apos;opposition et de suppression concernant vos données personnelles
                (y compris le retrait immédiat de votre CV ou de votre fiche contact).
              </p>
              <div className="mt-4 rounded-xl border border-white/10 bg-black/50 p-4 text-sm text-white/85">
                <p className="font-bold text-white">Pour exercer vos droits sans frais :</p>
                <p className="mt-1">
                  • Par email :{" "}
                  <a href={`mailto:${content.contact.email}`} className="font-bold text-lime-400 hover:underline">
                    {content.contact.email}
                  </a>
                </p>
                <p className="mt-1">
                  • Par téléphone ou WhatsApp :{" "}
                  <a href={`tel:${content.contact.phoneTel}`} className="font-bold text-lime-400 hover:underline">
                    {content.contact.phone}
                  </a>
                </p>
                <p className="mt-1">
                  • Sur place : Accueil {content.brand.name}, {content.contact.address},{" "}
                  {content.contact.city}.
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-white/55">
                Autorité nationale de contrôle au Sénégal : Commission de Protection des Données
                Personnelles (CDP) — www.cdp.sn.
              </p>
            </section>
          </div>
        </div>

        <Footer />
      </main>
    </SiteProvider>
  );
}
