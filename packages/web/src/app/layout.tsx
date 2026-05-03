import type { Metadata } from "next";
import "./globals.css";
import { WalletProvider } from "@/lib/wallet";
import { ConnectButton } from "@/components/ConnectButton";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = {
  title: "Workr — AI-Verified Work Marketplace",
  description: "Post jobs. Ship work. Get paid when AI says you delivered.",
  icons: {
    icon: "/logo.png",
    shortcut: "/logo.png",
    apple: "/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0a0a0a] text-neutral-100 font-mono antialiased">
        <WalletProvider>
          <nav className="border-b border-neutral-800 px-6 py-4 flex items-center justify-between">
            <a href="/" className="flex items-center" aria-label="workr home">
              <Logo size="sm" priority />
            </a>
            <div className="flex items-center gap-6 text-sm text-neutral-400">
              <a href="/jobs" className="hover:text-green-400 transition-colors">
                jobs
              </a>
              <a href="/dashboard" className="hover:text-green-400 transition-colors">
                dashboard
              </a>
              <a href="/profile" className="hover:text-green-400 transition-colors">
                profile
              </a>
              <ConnectButton />
            </div>
          </nav>
          <main className="max-w-5xl mx-auto px-6 py-10">{children}</main>
        </WalletProvider>
      </body>
    </html>
  );
}
