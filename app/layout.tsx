import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Moscow Arbitrage Bot", description: "USD/RUB cash desk route scanner" };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="ru"><body>{children}</body></html>;
}
