import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/nunito";
import "./globals.css";

export const metadata: Metadata = {
  title: "Jarvis AI · Command Hub",
  description: "Your local Life-OS command hub.",
};

export default function Layout({children}:Readonly<{children:React.ReactNode}>) {
  return <html lang="en"><body>{children}</body></html>;
}
