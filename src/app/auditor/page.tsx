'use client'

import { useState } from 'react'
import {
  useWriteContract,
  useWaitForTransactionReceipt,
  useReadContracts,
  useSignTypedData,
  useChainId,
  useConfig,
} from 'wagmi'
import { waitForTransactionReceipt } from '@wagmi/core'
import { isAddress, parseUnits, encodeAbiParameters } from 'viem'
import { useProtocol } from '@/hooks/useProtocol'
import { TxButton } from '@/components/TxButton'
import { PasswordGate } from '@/components/PasswordGate'
import {
  truncateAddress,
  formatNAV,
  formatUSDC,
  formatShares,
  useContractAddresses,
  fundVaultAbi,
  navConsumerAbi,
  navOracleAbi,
} from '@/lib/contracts'

export default function AuditorPage() {
  return (
    <PasswordGate label="Auditor Panel">
      <AuditorContent />
    </PasswordGate>
  )
}

function AuditorContent() {
  const { address, navPerShare, isManager, isAdmin, isLoading, refetch } = useProtocol()
  const { vaultAddress, navConsumerAddress, oracleAddress } = useContractAddresses()
  const chainId = useChainId()
  const config = useConfig()

  // Read auditor status from NAVConsumer + oracle state
  const { data: auditorData, refetch: refetchAuditor } = useReadContracts({
    contracts: [
      // NAVConsumer reads
      { address: navConsumerAddress, abi: navConsumerAbi, functionName: 'isAuditor', args: [address!] },
      { address: navConsumerAddress, abi: navConsumerAbi, functionName: 'lastNonce' },
      { address: navConsumerAddress, abi: navConsumerAbi, functionName: 'lastUpdatedAt' },
      { address: navConsumerAddress, abi: navConsumerAbi, functionName: 'lastBenchmarkPrice' },
      // NAV staleness
      { address: vaultAddress, abi: fundVaultAbi, functionName: 'navUpdatedAt' },
      { address: vaultAddress, abi: fundVaultAbi, functionName: 'maxNavStaleness' },
    ],
    query: { enabled: !!address && !!navConsumerAddress, refetchInterval: 10_000 },
  })

  const isAuditor = (auditorData?.[0]?.result ?? false) as boolean
  const lastNonce = (auditorData?.[1]?.result ?? 0n) as bigint
  const lastConsumerUpdate = (auditorData?.[2]?.result ?? 0n) as bigint
  const benchmarkPrice = (auditorData?.[3]?.result ?? 0n) as bigint
  const navUpdatedAt = (auditorData?.[4]?.result ?? 0n) as bigint
  const maxNavStaleness = (auditorData?.[5]?.result ?? 0n) as bigint

  const nowSec = BigInt(Math.floor(Date.now() / 1000))
  const navAge = nowSec > navUpdatedAt ? nowSec - navUpdatedAt : 0n
  const navIsStale = maxNavStaleness > 0n && navAge > maxNavStaleness

  // ── NAV Attestation ────────────────────────────────────────────────────────
  const [newNav, setNewNav] = useState('')
  const [attestPending, setAttestPending] = useState(false)
  const [attestError, setAttestError] = useState<string | null>(null)
  const [attestDone, setAttestDone] = useState(false)

  const { signTypedDataAsync } = useSignTypedData()
  const { writeContractAsync } = useWriteContract()

  async function handleAttest() {
    setAttestError(null)
    setAttestDone(false)
    setAttestPending(true)

    try {
      const parsed = parseFloat(newNav)
      if (isNaN(parsed) || parsed <= 0) throw new Error('Enter a valid NAV (e.g. 1.05)')

      const navValue = parseUnits(newNav, 6) // USDC units
      const timestamp = BigInt(Math.floor(Date.now() / 1000))
      const nonce = lastNonce + 1n

      // EIP-712 typed data matching NAVConsumer's domain
      const signature = await signTypedDataAsync({
        domain: {
          name: 'NAVConsumer',
          version: '1',
          chainId,
          verifyingContract: navConsumerAddress,
        },
        types: {
          NAVUpdate: [
            { name: 'vault', type: 'address' },
            { name: 'nav', type: 'uint256' },
            { name: 'timestamp', type: 'uint256' },
            { name: 'nonce', type: 'uint256' },
          ],
        },
        primaryType: 'NAVUpdate',
        message: {
          vault: vaultAddress,
          nav: navValue,
          timestamp,
          nonce,
        },
      })

      // Encode the report payload: (nav, timestamp, nonce, sig)
      const report = encodeAbiParameters(
        [
          { type: 'uint256' },
          { type: 'uint256' },
          { type: 'uint256' },
          { type: 'bytes' },
        ],
        [navValue, timestamp, nonce, signature]
      )

      // Submit to NAVConsumer.onReport()
      const hash = await writeContractAsync({
        address: navConsumerAddress,
        abi: navConsumerAbi,
        functionName: 'onReport',
        args: [report],
      })

      await waitForTransactionReceipt(config, { hash })

      setAttestDone(true)
      refetch()
      refetchAuditor()
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0].slice(0, 120) : 'Failed'
      setAttestError(msg)
    } finally {
      setAttestPending(false)
    }
  }

  // ── Dispute Management ─────────────────────────────────────────────────────
  const [disputeAddr, setDisputeAddr] = useState('')
  const [disputeError, setDisputeError] = useState<string | null>(null)
  const [disputeDone, setDisputeDone] = useState<string | null>(null)

  // Read redemption request for the address being inspected
  const { data: redemptionData, refetch: refetchRedemption } = useReadContracts({
    contracts: [
      {
        address: vaultAddress,
        abi: fundVaultAbi,
        functionName: 'redemptionRequests',
        args: [disputeAddr as `0x${string}`],
      },
    ],
    query: { enabled: isAddress(disputeAddr), refetchInterval: 10_000 },
  })

  const redemption = redemptionData?.[0]?.result as
    | readonly [bigint, bigint, bigint, boolean]
    | undefined
  const reqShares = redemption?.[0] ?? 0n
  const reqNav = redemption?.[1] ?? 0n
  const reqAt = redemption?.[2] ?? 0n
  const reqDisputed = redemption?.[3] ?? false
  const hasRedemption = reqShares > 0n

  const { writeContractAsync: writeDispute } = useWriteContract()

  async function handleDispute() {
    setDisputeError(null)
    setDisputeDone(null)
    try {
      if (!isAddress(disputeAddr)) throw new Error('Invalid address')
      const hash = await writeDispute({
        address: vaultAddress,
        abi: fundVaultAbi,
        functionName: 'disputeRedemption',
        args: [disputeAddr as `0x${string}`],
      })
      await waitForTransactionReceipt(config, { hash })
      setDisputeDone('Redemption disputed.')
      refetchRedemption()
    } catch (err) {
      setDisputeError(err instanceof Error ? err.message.split('\n')[0].slice(0, 120) : 'Failed')
    }
  }

  async function handleResolve(approve: boolean) {
    setDisputeError(null)
    setDisputeDone(null)
    try {
      if (!isAddress(disputeAddr)) throw new Error('Invalid address')
      const hash = await writeDispute({
        address: vaultAddress,
        abi: fundVaultAbi,
        functionName: 'resolveDispute',
        args: [disputeAddr as `0x${string}`, approve],
      })
      await waitForTransactionReceipt(config, { hash })
      setDisputeDone(approve ? 'Dispute approved — USDC sent.' : 'Dispute rejected — shares returned.')
      refetchRedemption()
      refetch()
    } catch (err) {
      setDisputeError(err instanceof Error ? err.message.split('\n')[0].slice(0, 120) : 'Failed')
    }
  }

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to access the auditor panel.</p>
      </PageWrap>
    )
  }

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-2">Auditor</h1>
      <p className="text-sm text-muted mb-6">
        Sign NAV attestations and manage redemption disputes.
      </p>

      {/* ── Status badges ─────────────────────────────────────────── */}
      <div className="flex gap-3 flex-wrap">
        <Badge ok={isAuditor} label={isAuditor ? 'Registered Auditor' : 'Not Auditor'} />
        <Badge ok={!navIsStale} label={navIsStale ? 'NAV Stale' : 'NAV Fresh'} />
        {benchmarkPrice !== 0n && (
          <span className="px-2 py-1 text-xs font-mono rounded bg-surface border border-border text-muted">
            ETH/USD: ${(Number(benchmarkPrice) / 1e8).toFixed(2)}
          </span>
        )}
      </div>

      {/* ── NAV info ──────────────────────────────────────────────── */}
      <div className="bg-surface border border-border rounded p-4 flex flex-col gap-2">
        <div className="flex justify-between text-sm">
          <span className="text-muted">Current NAV</span>
          <span className="font-mono text-text">{formatNAV(navPerShare)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted">Last updated</span>
          <span className="font-mono text-text">
            {navUpdatedAt > 0n ? `${navAge.toString()}s ago` : 'Never'}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted">Nonce</span>
          <span className="font-mono text-text">{lastNonce.toString()}</span>
        </div>
      </div>

      <hr className="border-border" />

      {/* ── NAV Attestation ───────────────────────────────────────── */}
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">NAV Attestation</h2>
        {!isAuditor && (
          <div className="bg-error/10 border border-error/30 rounded p-3 text-sm text-error">
            Your wallet is not registered as an auditor on NAVConsumer. Ask the admin to call{' '}
            <code className="font-mono text-xs">addAuditor({truncateAddress(address)})</code>.
          </div>
        )}
        <p className="text-xs text-muted">
          Enter the new NAV per share. Your wallet will sign an EIP-712 attestation, which is
          submitted to NAVConsumer on-chain. The Chainlink Price Feed benchmark is updated automatically.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={newNav}
            onChange={(e) => { setNewNav(e.target.value); setAttestDone(false) }}
            placeholder="1.0500"
            aria-label="New NAV value in USD"
            className={inputClass}
            disabled={attestPending || !isAuditor}
          />
          <TxButton
            onClick={handleAttest}
            disabled={!newNav || !isAuditor}
            isPending={attestPending}
          >
            Sign & Submit
          </TxButton>
        </div>
        {attestError && <p className="text-sm text-error">{attestError}</p>}
        {attestDone && (
          <p className="text-sm text-success">
            NAV attested to {formatNAV(parseUnits(newNav || '0', 6))}. Benchmark updated.
          </p>
        )}
      </section>

      <hr className="border-border" />

      {/* ── Dispute Management ────────────────────────────────────── */}
      <section className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Dispute Management</h2>
        <p className="text-xs text-muted">
          Look up a pending redemption by investor address. Dispute to block auto-release,
          or resolve an existing dispute.
        </p>

        <input
          type="text"
          value={disputeAddr}
          onChange={(e) => { setDisputeAddr(e.target.value); setDisputeDone(null) }}
          placeholder="Investor 0x..."
          aria-label="Investor address to check"
          className={`${inputClass} font-mono`}
        />

        {isAddress(disputeAddr) && hasRedemption && (
          <div className="bg-surface border border-border rounded p-4 flex flex-col gap-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted">Shares</span>
              <span className="font-mono text-text">{formatShares(reqShares)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">NAV at request</span>
              <span className="font-mono text-text">{formatNAV(reqNav)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">USDC owed</span>
              <span className="font-mono text-text">
                {formatUSDC((reqShares * reqNav) / BigInt(1e18))}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">Requested</span>
              <span className="font-mono text-text">
                {reqAt > 0n
                  ? `${(nowSec - reqAt).toString()}s ago`
                  : '—'}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted">Status</span>
              <span className={`font-mono text-sm ${reqDisputed ? 'text-error' : 'text-success'}`}>
                {reqDisputed ? 'DISPUTED' : 'Pending'}
              </span>
            </div>

            <div className="flex gap-2 mt-2">
              {!reqDisputed ? (
                <TxButton onClick={handleDispute} disabled={!isManager && !isAdmin}>
                  Dispute
                </TxButton>
              ) : (
                <>
                  <button
                    onClick={() => handleResolve(true)}
                    disabled={!isAdmin}
                    className="flex-1 px-4 py-3 text-sm font-medium rounded border border-success text-success
                      hover:bg-success hover:text-white transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => handleResolve(false)}
                    disabled={!isAdmin}
                    className="flex-1 px-4 py-3 text-sm font-medium rounded border border-error text-error
                      hover:bg-error hover:text-white transition-colors
                      disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Reject
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {isAddress(disputeAddr) && !hasRedemption && (
          <p className="text-sm text-muted">No pending redemption for this address.</p>
        )}

        {disputeError && <p className="text-sm text-error">{disputeError}</p>}
        {disputeDone && <p className="text-sm text-success">{disputeDone}</p>}
      </section>
    </PageWrap>
  )
}

// ── Shared UI ────────────────────────────────────────────────────────────────

function Badge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`px-2 py-1 text-xs font-medium rounded ${
        ok
          ? 'bg-success/10 text-success border border-success/30'
          : 'bg-error/10 text-error border border-error/30'
      }`}
    >
      {label}
    </span>
  )
}

const inputClass =
  'flex-1 bg-surface border border-border rounded px-4 py-3 text-text text-sm outline-none ' +
  'focus:border-accent focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg ' +
  'placeholder:text-muted disabled:opacity-50'

function PageWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-center px-4 py-16">
      <div className="w-full max-w-[480px] flex flex-col gap-6">
        {children}
      </div>
    </div>
  )
}
