import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AR Kids Studio",
  description: "Realtime collaborative canvas for student and teacher workflows."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
