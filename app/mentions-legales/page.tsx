import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowLeft, Scale, Building2, Server, ShieldCheck, Dumbbell } from "lucide-react";
import { getSiteContent } from "@/lib/content-store";
import { SiteProvider } from "@/lib/site-context";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Mentions Légales & Conditions d'Utilisation | SAMBA FITNESS Ndioum",
  description:
    "Mentions légales, identification de l'éditeur, hébergement et conditions générales d'utilisation du site officiel de la salle de sport SAMBA FITNESS à Ndioum (Sénégal).",
};

export const instant = false;

export default async function MentionsLegalesPage() {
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
            <Scale size={13} />
            <span>Informations juridiques • République du Sénégal</span>
          </div>

          <h1 className="font-sport mt-5 text-4xl uppercase tracking-wider text-white sm:text-6xl">
            Mentions Légales &amp; Conditions d&apos;Utilisation
          </h1>

          <p className="mt-4 text-sm leading-relaxed text-white/65 sm:text-base">
            Conformément aux dispositions de la{" "}
            <strong className="text-white">
              Loi sénégalaise n° 2008-08 du 25 janvier 2008 sur les transactions électroniques
            </strong>{" "}
            et de la réglementation en vigueur en République du Sénégal, les présentes mentions
            légales précisent l&apos;identité de l&apos;éditeur et les conditions d&apos;utilisation
            du site officiel de <strong className="text-white">{content.brand.name}</strong>.
          </p>

          <div className="mt-12 space-y-8">
            {/* 1. Éditeur */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Building2 size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  1. Éditeur du site
                </h2>
              </div>
              <div className="mt-4 space-y-2 text-sm leading-relaxed text-white/75">
                <p>
                  <strong className="text-white">Nom commercial :</strong> {content.brand.name} (Salle de sport, musculation, cardio &amp; remise en forme)
                </p>
                <p>
                  <strong className="text-white">Direction de la publication :</strong> Samba Diop, Fondateur &amp; Responsable de l&apos;établissement
                </p>
                <p>
                  <strong className="text-white">Adresse de l&apos;établissement :</strong>{" "}
                  {content.contact.address}, {content.contact.city} (Département de Podor, Région de Saint-Louis), République du Sénégal
                </p>
                <p>
                  <strong className="text-white">Téléphone / WhatsApp :</strong>{" "}
                  <a href={`tel:${content.contact.phoneTel}`} className="text-lime-400 hover:underline">
                    {content.contact.phone}
                  </a>
                </p>
                <p>
                  <strong className="text-white">Adresse email officielle :</strong>{" "}
                  <a href={`mailto:${content.contact.email}`} className="text-lime-400 hover:underline">
                    {content.contact.email}
                  </a>
                </p>
              </div>
            </section>

            {/* 2. Hébergement */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Server size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  2. Hébergement &amp; Infrastructure technique
                </h2>
              </div>
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-white/75">
                <p>
                  <strong className="text-white">Hébergement de l&apos;application web :</strong>{" "}
                  Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, États-Unis (communications chiffrées via protocole HTTPS/TLS).
                </p>
                <p>
                  <strong className="text-white">Hébergement sécurisé des données :</strong>{" "}
                  Supabase Inc. (base de données PostgreSQL protégée par contrôle d&apos;accès par rôle et chiffrement des données en transit et au repos).
                </p>
              </div>
            </section>

            {/* 3. Propriété intellectuelle */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <ShieldCheck size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  3. Propriété intellectuelle
                </h2>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/75">
                L&apos;ensemble des éléments figurant sur ce site (dénomination{" "}
                <strong className="text-white">{content.brand.name}</strong>, identité visuelle, textes,
                structure, code source et supports graphiques) est protégé par la législation
                sénégalaise et les conventions internationales relatives à la propriété
                intellectuelle. Toute reproduction, représentation ou exploitation non autorisée,
                totale ou partielle, est interdite sans l&apos;accord écrit préalable de la direction
                de {content.brand.name}.
              </p>
            </section>

            {/* 4. Pratique sportive & Responsabilité */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <div className="flex items-center gap-3 text-lime-400">
                <Dumbbell size={20} />
                <h2 className="text-lg font-black uppercase tracking-wide text-white">
                  4. Conditions d&apos;accès au club &amp; Pratique sportive
                </h2>
              </div>
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-white/75">
                <p>
                  Les informations présentées sur le site ont un caractère informatif. L&apos;inscription
                  définitive et le règlement des abonnements (Espèces, Wave ou Orange Money)
                  s&apos;effectuent directement auprès de l&apos;accueil de la salle à Ndioum. Aucun
                  prélèvement bancaire en ligne n&apos;est effectué sur ce site.
                </p>
                <p>
                  Tout adhérent s&apos;engage à vérifier auprès d&apos;un professionnel de santé son
                  aptitude à la pratique d&apos;activités physiques et sportives (musculation, cardio,
                  cross-training, sports de combat, cours collectifs), ainsi qu&apos;à respecter les
                  consignes de sécurité, d&apos;hygiène (port de chaussures propres et utilisation
                  d&apos;une serviette sur les équipements) et le règlement intérieur affiché au club.
                </p>
              </div>
            </section>

            {/* 5. Protection des données & Droit applicable */}
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
              <h2 className="text-lg font-black uppercase tracking-wide text-white">
                5. Données personnelles &amp; Droit applicable
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-white/75">
                Le traitement des données personnelles collectées via nos formulaires (demande de
                renseignements, gestion des abonnements, recrutement) respecte la{" "}
                <strong className="text-white">
                  Loi n° 2008-12 du 25 janvier 2008 portant sur la Protection des données à caractère
                  personnel au Sénégal
                </strong>
                . Consultez notre{" "}
                <Link href="/confidentialite" className="font-bold text-lime-400 underline hover:text-lime-300">
                  Politique de Confidentialité
                </Link>{" "}
                pour connaître vos droits et modalités d&apos;exercice.
              </p>
              {content.legal?.cdpReceiptNumber && (
                <p className="mt-3 rounded-xl border border-lime-400/25 bg-lime-400/5 px-4 py-2.5 text-xs font-semibold text-lime-300">
                  Déclaration CDP Sénégal — Récépissé N° {content.legal.cdpReceiptNumber}
                </p>
              )}
              <p className="mt-3 text-sm leading-relaxed text-white/75">
                Les présentes mentions légales sont régies par le{" "}
                <strong className="text-white">droit sénégalais</strong>. En cas de différend et à
                défaut de résolution amiable, les juridictions compétentes de la République du
                Sénégal seront seules saisies.
              </p>
            </section>
          </div>
        </div>

        <Footer />
      </main>
    </SiteProvider>
  );
}
