import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/figtree";
import "./globals.css";
import { BottomNav } from "@/components/BottomNav";
import { MeProvider } from "@/components/Me";
import { WorkspaceBar } from "@/components/WorkspaceBar";

export const metadata: Metadata = {
  title: "Ex Libris — minha biblioteca",
  description: "Catalogue seus livros por foto e saiba em qual estante cada um está",
  applicationName: "Ex Libris",
  appleWebApp: { capable: true, title: "Ex Libris", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon-192.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1, // evita zoom automático do iPhone ao tocar nos campos
  viewportFit: "cover",
  themeColor: "#16110e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <MeProvider>
          <main className="flex-1 w-full max-w-2xl mx-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-28">
            <WorkspaceBar />
            {children}
          </main>
          <BottomNav />
        </MeProvider>
      </body>
    </html>
  );
}
