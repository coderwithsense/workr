"use client";

import { useWallet, shortAddr } from "@/lib/wallet";

export function ConnectButton() {
  const { address, connect, disconnect, connecting, ready, onCorrectChain, switchToOg, switching } = useWallet();

  if (!ready) {
    return (
      <span className="text-xs text-neutral-600 px-3 py-1.5">loading…</span>
    );
  }

  if (address) {
    return (
      <div className="inline-flex items-center gap-2">
        {!onCorrectChain && (
          <button
            onClick={switchToOg}
            disabled={switching}
            className="text-xs border border-yellow-500/40 hover:border-yellow-400 text-yellow-400 px-2.5 py-1.5 transition-colors inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-yellow-400" />
            {switching ? "switching…" : "wrong network"}
          </button>
        )}
        <button
          onClick={disconnect}
          title="click to disconnect"
          className={`text-xs border px-3 py-1.5 transition-colors inline-flex items-center gap-2 ${
            onCorrectChain
              ? "border-green-500/40 hover:border-red-500/60 hover:text-red-400 text-green-400"
              : "border-neutral-700 text-neutral-400 hover:border-red-500/60 hover:text-red-400"
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${onCorrectChain ? "bg-green-400" : "bg-yellow-400"}`} />
          {shortAddr(address)}
        </button>
      </div>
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
