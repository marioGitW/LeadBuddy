import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LeadBuddy",
  description: "Коментари, потенцијални купувачи и нарачки од Instagram на едно место",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="mk">
      <body className="min-h-screen bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}
