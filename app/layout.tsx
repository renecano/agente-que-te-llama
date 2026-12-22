import type { Metadata, Viewport } from "next";
import { Familjen_Grotesk } from "next/font/google";
import "./globals.css";

const letra = Familjen_Grotesk({ subsets: ["latin"], variable: "--letra" });

export const metadata: Metadata = {
  title: "El agente que te llama",
  description: "Un agente de voz que te llama con el resumen de tu día y al que le puedes pedir cosas hablando.",
};
export const viewport: Viewport = { themeColor: "#16264a" };

export default function Raiz({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-MX" className={letra.variable}>
      <body>{children}</body>
    </html>
  );
}
