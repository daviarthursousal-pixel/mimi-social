import type { Metadata, Viewport } from "next";
import { DM_Sans, Nunito } from "next/font/google";
import "@/styles/mimi.css";
import { SpatialBackground } from "@/components/SpatialScene";
import { MimiProvider } from "@/components/MimiContext";

const nunito = Nunito({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-nunito",
});

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-dm-sans",
});

export const metadata: Metadata = {
  title: "mimi — seu cantinho na internet",
  description:
    "Uma rede social aconchegante para compartilhar momentos, fotos, enquetes e ideias bonitas.",
};

export const viewport: Viewport = {
  themeColor: "#fff6fb",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${nunito.variable} ${dmSans.variable}`}>
      <body>
        <MimiProvider>
          <SpatialBackground />
          {children}
        </MimiProvider>
      </body>
    </html>
  );
}
