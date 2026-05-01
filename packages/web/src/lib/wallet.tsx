"use client";

/**
 * Minimal MetaMask wallet context. No wagmi, no rainbowkit — just ethers.
 * Exposes { address, signer, connect, disconnect, ready }.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type Eip1193Provider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<any>;
  on?: (event: string, handler: (...args: any[]) => void) => void;
  removeListener?: (event: string, handler: (...args: any[]) => void) => void;
};

declare global {
  interface Window {
    ethereum?: Eip1193Provider;
  }
}

// 0G Galileo testnet
export const OG_TESTNET = {
  chainId: 16602,
  hexChainId: "0x40DA",
  name: "0G-Galileo-Testnet",
  rpcUrl: "https://evmrpc-testnet.0g.ai",
  explorer: "https://chainscan-galileo.0g.ai",
  currency: { name: "0G", symbol: "0G", decimals: 18 },
};

type WalletState = {
  address: string | null;
  signer: any | null; // ethers.Signer at runtime
  chainId: number | null;
  onCorrectChain: boolean;
  ready: boolean; // ethers loaded
  connecting: boolean;
  switching: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  switchToOg: () => Promise<void>;
};

const Ctx = createContext<WalletState | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [signer, setSigner] = useState<any | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ethers, setEthers] = useState<any>(null);

  // Lazy-load ethers on the client only.
  useEffect(() => {
    let cancelled = false;
    import("ethers")
      .then((mod) => {
        if (!cancelled) {
          setEthers(mod);
          setReady(true);
        }
      })
      .catch((e) => setError(`failed to load ethers: ${e.message}`));
    return () => {
      cancelled = true;
    };
  }, []);

  // Restore an already-authorized account + current chain on reload.
  useEffect(() => {
    if (!ethers || !window.ethereum) return;
    (async () => {
      try {
        const accounts: string[] = await window.ethereum!.request({
          method: "eth_accounts",
        });
        const cidHex: string = await window.ethereum!.request({
          method: "eth_chainId",
        });
        setChainId(parseInt(cidHex, 16));
        if (accounts && accounts[0]) {
          const provider = new ethers.BrowserProvider(window.ethereum);
          const s = await provider.getSigner();
          setSigner(s);
          setAddress(accounts[0]);
        }
      } catch {
        /* ignore */
      }
    })();
  }, [ethers]);

  // React to MetaMask account/chain changes.
  useEffect(() => {
    if (!window.ethereum?.on) return;
    const onAccounts = (accs: string[]) => {
      if (!accs.length) {
        setAddress(null);
        setSigner(null);
      } else {
        setAddress(accs[0]);
        // refresh signer so it points at the new account
        if (ethers && window.ethereum) {
          new ethers.BrowserProvider(window.ethereum)
            .getSigner()
            .then(setSigner)
            .catch(() => {});
        }
      }
    };
    const onChain = (hex: string) => {
      setChainId(parseInt(hex, 16));
      // refresh the signer so subsequent calls hit the new RPC
      if (ethers && window.ethereum) {
        new ethers.BrowserProvider(window.ethereum)
          .getSigner()
          .then(setSigner)
          .catch(() => {});
      }
    };
    window.ethereum.on("accountsChanged", onAccounts);
    window.ethereum.on("chainChanged", onChain);
    return () => {
      window.ethereum?.removeListener?.("accountsChanged", onAccounts);
      window.ethereum?.removeListener?.("chainChanged", onChain);
    };
  }, [ethers]);

  const connect = useCallback(async () => {
    if (!ethers) return;
    if (!window.ethereum) {
      setError("MetaMask not detected. Install it and refresh.");
      return;
    }
    setConnecting(true);
    setError(null);
    try {
      const accounts: string[] = await window.ethereum.request({
        method: "eth_requestAccounts",
      });
      const cidHex: string = await window.ethereum.request({
        method: "eth_chainId",
      });
      setChainId(parseInt(cidHex, 16));
      const provider = new ethers.BrowserProvider(window.ethereum);
      const s = await provider.getSigner();
      setSigner(s);
      setAddress(accounts[0]);
    } catch (e: any) {
      setError(e.message ?? "connect failed");
    } finally {
      setConnecting(false);
    }
  }, [ethers]);

  const disconnect = useCallback(() => {
    setAddress(null);
    setSigner(null);
  }, []);

  const switchToOg = useCallback(async () => {
    if (!window.ethereum) return;
    setSwitching(true);
    setError(null);
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: OG_TESTNET.hexChainId }],
      });
    } catch (e: any) {
      // 4902 = chain not added yet
      if (e.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: OG_TESTNET.hexChainId,
                chainName: OG_TESTNET.name,
                rpcUrls: [OG_TESTNET.rpcUrl],
                blockExplorerUrls: [OG_TESTNET.explorer],
                nativeCurrency: OG_TESTNET.currency,
              },
            ],
          });
        } catch (addErr: any) {
          setError(addErr.message ?? "failed to add 0G network");
        }
      } else {
        setError(e.message ?? "failed to switch network");
      }
    } finally {
      setSwitching(false);
    }
  }, []);

  const onCorrectChain = chainId === OG_TESTNET.chainId;

  const value = useMemo<WalletState>(
    () => ({
      address,
      signer,
      chainId,
      onCorrectChain,
      ready,
      connecting,
      switching,
      error,
      connect,
      disconnect,
      switchToOg,
    }),
    [
      address,
      signer,
      chainId,
      onCorrectChain,
      ready,
      connecting,
      switching,
      error,
      connect,
      disconnect,
      switchToOg,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet must be used inside <WalletProvider>");
  return v;
}

/** Tiny formatter so the connect button shows 0x1234…abcd */
export function shortAddr(a: string | null | undefined) {
  if (!a) return "";
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}
