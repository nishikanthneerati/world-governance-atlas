import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import "@fontsource-variable/bricolage-grotesque/wght.css";
import "@fontsource-variable/instrument-sans/wght.css";
import "./globals.css";
import { ServiceWorkerRegistrar } from "@/components/app/pwa";

const site = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "AFTER — Private dating. Real chemistry. Your terms.", template: "%s · AFTER" },
  description:
    "AFTER is a free, privacy-first dating app for adults. Thoughtful profiles, personal ads, and control over who sees you.",
  applicationName: "AFTER",
  appleWebApp: { capable: true, title: "AFTER", statusBarStyle: "default" },
  formatDetection: { telephone: false, email: false, address: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "AFTER",
    description: "Private dating. Real chemistry. Your terms.",
    siteName: "AFTER",
    type: "website",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const ACCENT_SCRIPT = `(function(){try{var a=localStorage.getItem("after-accent");if(a&&a!=="orange")document.documentElement.dataset.accent=a;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        {/* Applies the chosen neon before first paint, so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: ACCENT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        {children}
        <Toaster
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-2xl !border-line !bg-paper !text-ink !shadow-float !font-sans",
              actionButton: "!bg-wine !text-paper !rounded-full",
            },
          }}
        />
        <ServiceWorkerRegistrar />
      </body>
    </html>
  );
}
