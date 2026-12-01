import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import PwaRegister from "@/components/PwaRegister";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#080808",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

const resolvedSiteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "https://sambafitness.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(resolvedSiteUrl),
  title: "SAMBAFITNESS | Salle de sport à Ndioum, Sénégal",
  description:
    "SAMBAFITNESS, salle de sport à Ndioum sur la route nationale, en face de la mairie : musculation, cardio, cross-training, boxe et cours collectifs. Rejoignez-nous ! Tél : +221 78 957 35 53.",
  keywords: [
    "salle de sport ndioum",
    "fitness ndioum",
    "musculation ndioum",
    "salle de sport sénégal",
    "salle de sport podor",
    "boxe ndioum",
    "sambafitness",
  ],
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "SambaFitness",
  },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    apple: [{ url: "/apple-icon.svg", type: "image/svg+xml" }],
  },
  openGraph: {
    title: "SAMBAFITNESS | Salle de sport à Ndioum",
    description:
      "Musculation, cardio, cross-training, boxe et cours collectifs à Ndioum, en face de la mairie. Rejoignez-nous !",
    siteName: "SAMBAFITNESS",
    locale: "fr_SN",
    type: "website",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "SAMBA FITNESS - Salle de sport & Bien-être à Ndioum",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "SAMBAFITNESS | Salle de sport à Ndioum",
    description:
      "Musculation, cardio, cross-training, boxe et cours collectifs à Ndioum. Rejoignez-nous !",
    images: ["/og-image.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased font-sans`}
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <PwaRegister />
      </body>
    </html>
  );
}
