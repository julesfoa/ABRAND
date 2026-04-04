/**
 * Mock auditor attestation API.
 *
 * Returns an EIP-712 signed NAV payload. In production, this endpoint would be
 * operated by a licensed third-party fund administrator (the "auditor"). For the
 * hackathon demo, the team signs as the auditor using AUDITOR_PRIVATE_KEY.
 *
 * Chainlink Functions JS source fetches this endpoint on each upkeep cycle.
 *
 * Response shape:
 *   { nav: string, timestamp: string, nonce: string, sig: string }
 *   All numeric values are stringified BigInt hex (0x-prefixed) for safe JSON transport.
 */

import { NextResponse } from "next/server";
import { createWalletClient, http, toHex } from "viem";
import fs from "fs";
import path from "path";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";

const VAULT_ADDRESS = process.env.NEXT_PUBLIC_VAULT_ADDRESS as `0x${string}`;
const ORACLE_ADDRESS = process.env.NEXT_PUBLIC_ORACLE_ADDRESS as `0x${string}`;
const AUDITOR_PRIVATE_KEY = process.env.AUDITOR_PRIVATE_KEY as `0x${string}`;

// NAV is set here by the fund manager. In production, this would be fetched
// from an authenticated fund admin system (e.g. prime broker API, verified NAV report).
// For demo: read from env or default to $1.05 (5% return).
const CURRENT_NAV_USDC = BigInt(
  process.env.DEMO_NAV_USDC ?? "1050000" // 1.05e6 = $1.05
);

// Nonce persisted to disk so server restarts don't reset it.
// In production, use a database with atomic increment.
const NONCE_FILE = path.join(process.cwd(), ".nonce");

function readNonce(): bigint {
  try {
    return BigInt(fs.readFileSync(NONCE_FILE, "utf8").trim());
  } catch {
    return BigInt(1);
  }
}

function writeNonce(nonce: bigint): void {
  fs.writeFileSync(NONCE_FILE, nonce.toString(), "utf8");
}

export async function GET() {
  if (!AUDITOR_PRIVATE_KEY) {
    return NextResponse.json(
      { error: "AUDITOR_PRIVATE_KEY not set" },
      { status: 500 }
    );
  }
  if (!VAULT_ADDRESS || !ORACLE_ADDRESS) {
    return NextResponse.json(
      { error: "VAULT or ORACLE address not configured" },
      { status: 500 }
    );
  }

  const account = privateKeyToAccount(AUDITOR_PRIVATE_KEY);
  const client = createWalletClient({
    account,
    chain: baseSepolia,
    transport: http(),
  });

  const nav = CURRENT_NAV_USDC;
  const timestamp = BigInt(Math.floor(Date.now() / 1000));
  const nonce = readNonce();

  // EIP-712 domain separator (must match NAVOracle constructor)
  const domain = {
    name: "NAVOracle",
    version: "1",
    chainId: baseSepolia.id,
    verifyingContract: ORACLE_ADDRESS,
  } as const;

  const types = {
    NAVUpdate: [
      { name: "vault", type: "address" },
      { name: "nav", type: "uint256" },
      { name: "timestamp", type: "uint256" },
      { name: "nonce", type: "uint256" },
    ],
  } as const;

  const message = {
    vault: VAULT_ADDRESS,
    nav,
    timestamp,
    nonce,
  };

  const sig = await client.signTypedData({ domain, types, primaryType: "NAVUpdate", message });

  // Persist incremented nonce so server restarts don't allow replay
  writeNonce(nonce + BigInt(1));

  return NextResponse.json({
    nav: toHex(nav),
    timestamp: toHex(timestamp),
    nonce: toHex(nonce),
    sig,
    // Human-readable for debugging
    _debug: {
      navFormatted: `$${(Number(nav) / 1e6).toFixed(6)}`,
      auditor: account.address,
      vaultAddress: VAULT_ADDRESS,
    },
  });
}
