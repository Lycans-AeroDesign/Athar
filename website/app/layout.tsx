import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { site } from "@/content/site";
import "./globals.css";

const inter = localFont({
  src: "./fonts/Inter-VariableFont_opsz_wght.ttf",
  variable: "--font-inter",
  display: "swap",
});
const mono = localFont({
  src: "./fonts/JetBrainsMono-VariableFont_wght.ttf",
  variable: "--font-jetbrains-mono",
  display: "swap",
});
const newsreader = localFont({
  src: "./fonts/Newsreader-Italic.woff2",
  variable: "--font-newsreader",
  style: "italic",
  display: "swap",
});
const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic"],
  weight: ["500", "600"],
  variable: "--font-plex-arabic",
  display: "swap",
});

const ogAlt = "Athar — Knowledge that doesn't graduate. An open-source, self-hosted knowledge management system.";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: site.title,
  description: site.description,
  keywords: site.keywords,
  applicationName: site.name,
  authors: [{ name: "Lycans AeroDesign", url: "https://github.com/Lycans-AeroDesign" }],
  alternates: { canonical: `${site.url}/` },
  openGraph: {
    type: "website",
    url: `${site.url}/`,
    siteName: site.name,
    title: site.title,
    description: site.description,
    locale: "en_US",
    images: [{ url: `${site.url}/og.png`, width: 1200, height: 630, alt: ogAlt }],
  },
  twitter: {
    card: "summary_large_image",
    images: [`${site.url}/og.png`],
    title: site.title,
    description: site.description,
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0d14" },
    { media: "(prefers-color-scheme: light)", color: "#f7f5f0" },
  ],
};

// Runs before paint: applies a saved theme choice. Light is the default.
const bootScript = `(function(){try{if(localStorage.getItem('athar-theme')==='dark')document.documentElement.dataset.theme='dark';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${mono.variable} ${newsreader.variable} ${plexArabic.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-md focus:bg-accent focus:px-4 focus:py-2 focus:text-accent-fg"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
