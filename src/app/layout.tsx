import { APP_NAME } from "@/lib/brand";
import { SITE_URL } from "@/lib/site-url";
import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Toaster } from "@/components/ui/toaster";
import { PwaRegister } from "@/components/pwa-register";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import { TimeZoneSync } from "@/components/time-zone-sync";
import { Suspense } from "react";
import { AmbientProvider } from "@/components/ambient/ambient-stage";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: `${APP_NAME} — Your Personal Entertainment Universe`,
    template: `%s | ${APP_NAME}`,
  },
  description:
    "Track what you watch, discover what's next, and never miss a new episode. Your personal TV and movie tracking companion.",
  keywords: ["TV tracker", "movie tracker", "watch history", "episode tracker"],
  authors: [{ name: APP_NAME }],
  creator: APP_NAME,
  metadataBase: new URL(SITE_URL),
  manifest: "/manifest.json",
  applicationName: APP_NAME,
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  // Next emits the standardised `mobile-web-app-capable`; iOS before 16.4 only
  // honours the apple-prefixed spelling, so declare it too.
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: {
    icon: [
      { url: "/images/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/images/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/images/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    title: APP_NAME,
    description: "Your personal entertainment tracking universe",
    siteName: APP_NAME,
  },
  // Large preview cards where a page has an image (lists, profiles, reviews).
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#090a0e",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  // Lets the app paint into the notch / home-indicator area when installed,
  // which the .pt-safe / .pb-safe utilities then pad back out.
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-background font-sans antialiased">
        <Providers>
          {/* useSearchParams needs a Suspense boundary to keep static pages static. */}
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          {/* The ambient light behind every page (components/ambient). */}
          <AmbientProvider>{children}</AmbientProvider>
          <Toaster />
          <PwaRegister />
          <TimeZoneSync />
        </Providers>
      </body>
    </html>
  );
}
