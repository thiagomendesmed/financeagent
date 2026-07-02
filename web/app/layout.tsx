import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Agente Financeiro",
  description: "Assistente de finanças pessoais com LangGraph + MCP + Supabase",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
