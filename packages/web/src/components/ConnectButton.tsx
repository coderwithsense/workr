"use client";

import { useWallet, shortAddr } from "@/lib/wallet";

export function ConnectButton() {
  const { address, connect, disconnect, connecting, ready } = useWallet();

  if (!ready) {
    return (
      <span className="text-xs text-neutral-600 px-3 py-1.5">loading…</span>
    );
  }

  if (address) {
    return (
      <button
        onClick={disconnect}
        title="click to disconnect"
        className="text-xs border border-green-500/40 hover:border-red-500/60 hover:text-red-400 text-green-400 px-3 py-1.5 transition-colors inline-flex items-center gap-2"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-green-400" />
        {shortAddr(address)}
      </button>
    );
  }

  return (
    <button
      onClick={connect}
      disabled={connecting}
      className="text-xs border border-neutral-700 hover:border-green-500 hover:text-green-400 text-neutral-300 px-3 py-1.5 transition-colors disabled:opacity-50"
    >
      {connecting ? "connecting…" : "connect wallet"}
    </button>
  );
}
