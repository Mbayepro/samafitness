import { Suspense } from "react";
import { connection } from "next/server";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import BandeauMarquee from "@/components/BandeauMarquee";
import RecruitmentBanner from "@/components/RecruitmentBanner";
import Services from "@/components/Services";
import Salles from "@/components/Salles";
import Tarifs from "@/components/Tarifs";
import Boutique from "@/components/Boutique";
import Coachs from "@/components/Coachs";
import FAQ from "@/components/FAQ";
import Contact from "@/components/Contact";
import Footer from "@/components/Footer";
import WhatsAppButton from "@/components/WhatsAppButton";
import { getSiteContent } from "@/lib/content-store";
import { SiteProvider } from "@/lib/site-context";
import { isRecruitmentOpen } from "@/lib/recruitment-config";

export const instant = false;

export default async function Home() {
  await connection();
  const content = await getSiteContent();
  const recruitmentOpen = isRecruitmentOpen();

  return (
    <SiteProvider content={content}>
      <main className="min-h-screen bg-[#080808] text-white selection:bg-lime-400 selection:text-black">
        {/* Navigation Header */}
        <Navbar recruitmentOpen={recruitmentOpen} />

        {/* Hero Section with location bar */}
        <Hero />

        {/* Continuous athletic ticker band */}
        <BandeauMarquee />

        {/* Campagne officielle de Recrutement (masquée automatiquement après le 20 Déc 2026) */}
        {recruitmentOpen && <RecruitmentBanner />}

        {/* Nos Services (Musculation, Cardio, Cross, Combat, Cours collectifs) */}
        <Services />

        {/* Notre salle à Ndioum + carte */}
        <Salles />

        {/* Nos Formules (tarifs sur demande) */}
        <Tarifs />

        {/* Boutique & Nutrition (activable/désactivable depuis l'Admin) */}
        <Boutique />

        {/* Coach fondateur */}
        <Coachs />

        {/* FAQ Accordion */}
        <FAQ />

        {/* Formulaire d'inscription & Contact */}
        <Suspense fallback={<div className="min-h-96 bg-[#080808]" />}>
          <Contact />
        </Suspense>

        {/* Footer */}
        <Footer />

        {/* Floating WhatsApp Quick Contact Button */}
        <WhatsAppButton />
      </main>
    </SiteProvider>
  );
}