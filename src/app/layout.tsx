import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/providers";
import { HttpErrorToast } from "@/components/api/http-error-toast";
import { Toaster } from "@/components/ui/sonner";
import { StationGate } from "@/components/station/station";
import { SplashScreen } from "@/components/shared/splash-screen"
import { PwaLinkGuard } from "@/components/shared/pwa-link-guard"
import { GuideProvider } from "@/components/shared/guide/guide-provider"

const montserrat = localFont({
  variable: "--font-montserrat",
  src: "../../assets/fonts/Montserrat-Variable.woff2",
  display: "swap",
});

const poppins = localFont({
  variable: "--font-poppins",
  src: "../../assets/fonts/Poppins-Variable.woff2",
  weight: "400",
  display: "swap",
});

const spaceMono = localFont({
  variable: "--font-space-mono",
  src: "../../assets/fonts/SpaceMono-Variable.woff2",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Multi-POS",
    template: "%s | Multi-POS",
  },
  description:
    "Sistema Multi-POS: punto de venta multi-sucursal, panel administrativo y portal de clientes.",
  applicationName: "Multi-POS",
  manifest: "/manifest.json",
  icons: { icon: "/favicon.ico", apple: "/brand/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0f172a" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0a" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      suppressHydrationWarning
      className={`${montserrat.variable} ${poppins.variable} ${spaceMono.variable}`}
    >
      <body className="font-sans antialiased" suppressHydrationWarning>
        {/* Prevent white flash on PWA cold start */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var c="#0f172a";if(window.matchMedia&&window.matchMedia("(prefers-color-scheme:dark)").matches)c="#0a0a0a";document.documentElement.style.background=c;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute("content",c)})()`,
          }}
        />
        <Providers>
          <SplashScreen />
          <PwaLinkGuard />
          <HttpErrorToast />
          <Toaster position="top-center" />
          <StationGate />
          {children}
          {/* La guía puede cruzar panel, POS, agenda, reservaciones, cocina y portal. */}
          <GuideProvider />
        </Providers>
        {/* El service worker (push + caché) solo corre en builds de producción:
          en dev estorba con respuestas cacheadas viejas y jobs de push falsos. */}
        {process.env.NODE_ENV === "production" && (
          <script
            dangerouslySetInnerHTML={{
              __html: `if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){})})}`,
            }}
          />
        )}
      </body>
    </html>
  );
}
