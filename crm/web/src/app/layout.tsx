import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { CrmProvider } from "@/lib/store";
import Shell from "@/components/Shell";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AI Makers Club · CRM",
  description: "Conversas, pipeline e configuração do agente de WhatsApp",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full`}>
      <body className="h-full font-sans">
        <CrmProvider>
          <Shell>{children}</Shell>
        </CrmProvider>
      </body>
    </html>
  );
}
