import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SAJAG AI — Disaster Intelligence & Response Platform",
  description:
    "See the danger. Understand the emergency. Coordinate the response. AI-powered flood and landslide reporting and coordination platform for Nepal.",
};

export default function RootLayout({
  children, 
}: Readonly< {
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link
          rel="stylesheet"
          href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
          crossOrigin=""
        />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
