import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "IRONCORE FITNESS · Train with purpose",
    template: "%s · IRONCORE FITNESS",
  },
  description: "A premium fitness club built around real coaching, intentional training, and a stronger you.",
  applicationName: "IRONCORE FITNESS",
  themeColor: "#0b0c0d",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
