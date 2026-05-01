/**
 * Server-side 0G Compute broker. Used for system inference — acceptance
 * criteria generation when a job is posted, and verification when work ships.
 *
 * The user-facing chat agent does NOT use this. It runs in the browser
 * signed by the connected wallet.
 *
 * One-time bootstrap (operator does this from a script or the CLI):
 *   1. broker.ledger.depositFund(3)
 *   2. broker.ledger.transferFund(provider, "inference", 1n*10n**18n)
 * After that, calls just work until the sub-account drains.
 */

import { getOgConfig, requireSigner } from "./config";

type Broker = any;
let _broker: Broker | null = null;

async function load() {
  // eval('require') keeps webpack from resolving these at build time.
  // eslint-disable-next-line no-eval
  const req = eval("require") as NodeRequire;
  const sdk = req("@0gfoundation/0g-compute-ts-sdk");
  const ethersMod = req("ethers");
  const ethers = ethersMod.ethers ?? ethersMod;
  return { sdk, ethers };
}

async function getBroker(): Promise<Broker> {
  if (_broker) return _broker;
  const cfg = getOgConfig();
  requireSigner(cfg);
  const { sdk, ethers } = await load();
  const provider = new ethers.JsonRpcProvider(cfg.rpcUrl);
  const wallet = new ethers.Wallet(cfg.privateKey, provider);
  _broker = await sdk.createZGComputeNetworkBroker(wallet);
  return _broker;
}

/**
 * Pick a chatbot service. We cache the chosen provider for the process so we
 * don't hit listService on every call. Set OG_INFERENCE_PROVIDER to pin one.
 */
let _provider: { address: string; endpoint: string; model: string } | null = null;

async function pickProvider() {
  if (_provider) return _provider;
  const broker = await getBroker();
  const pinned = process.env.OG_INFERENCE_PROVIDER;
  if (pinned) {
    const { endpoint, model } = await broker.inference.getServiceMetadata(pinned);
    _provider = { address: pinned, endpoint, model };
    return _provider;
  }
  const services: any[] = await broker.inference.listService();
  const chosen = services.find((s) => s.serviceType === "chatbot") ?? services[0];
  if (!chosen) throw new Error("No 0G inference providers available");
  const { endpoint, model } = await broker.inference.getServiceMetadata(chosen.provider);
  _provider = { address: chosen.provider, endpoint, model };
  return _provider;
}

export type ServerChatOpts = {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  jsonMode?: boolean;
  temperature?: number;
  max_tokens?: number;
};

export async function serverChatComplete(
  opts: ServerChatOpts,
): Promise<{ content: string; raw: any }> {
  const broker = await getBroker();
  const { address, endpoint, model } = await pickProvider();
  const headers = await broker.inference.getRequestHeaders(address);

  const body: Record<string, unknown> = {
    model,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.max_tokens ?? 800,
  };
  if (opts.jsonMode) body.response_format = { type: "json_object" };

  const res = await fetch(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`0G inference ${res.status}: ${text.slice(0, 400)}`);
  }
  const data = await res.json();
  const content: string = data?.choices?.[0]?.message?.content ?? "";
  return { content, raw: data };
}
