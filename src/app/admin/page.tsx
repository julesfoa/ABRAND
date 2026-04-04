'use client'

import { useState } from 'react'
import { useWriteContract, useWaitForTransactionReceipt, useReadContracts, useConfig, useChainId } from 'wagmi'
import { waitForTransactionReceipt } from '@wagmi/core'
import { isAddress, parseUnits } from 'viem'
import { useProtocol } from '@/hooks/useProtocol'
import { TxButton } from '@/components/TxButton'
import { PasswordGate } from '@/components/PasswordGate'
import {
  truncateAddress,
  formatNAV,
  useContractAddresses,
  INVESTOR_ROLE,
  fundVaultAbi,
  navOracleAbi,
} from '@/lib/contracts'

interface InvestorRow {
  address: string
  revoking: boolean
}

export default function AdminPage() {
  return (
    <PasswordGate label="Admin Panel">
      <AdminContent />
    </PasswordGate>
  )
}

function AdminContent() {
  const { address, isAdmin, isManager, navPerShare, maxExitBps, isLoading, refetch } = useProtocol()
  const { vaultAddress, oracleAddress } = useContractAddresses()
  const config = useConfig()
  const chainId = useChainId()

  // ── Oracle NAV push ───────────────────────────────────────────────────────
  const [oraclePending, setOraclePending] = useState(false)
  const [oracleError, setOracleError] = useState<string | null>(null)
  const [oracleDone, setOracleDone] = useState(false)
  const { writeContractAsync: writeOracle } = useWriteContract()

  async function handleOraclePush() {
    if (!oracleAddress) { setOracleError('Oracle address not configured.'); return }
    setOracleError(null)
    setOracleDone(false)
    setOraclePending(true)
    try {
      // 1. Fetch auditor-signed NAV payload
      const res = await fetch(`/api/nav-attestation?chainId=${chainId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error ?? `Attestation API error ${res.status}`)
      }
      const { nav, timestamp, nonce, sig } = await res.json()

      // 2. Submit to NAVOracle.submitSignedNAV — EIP-712 sig is the only auth
      const hash = await writeOracle({
        address: oracleAddress,
        abi: navOracleAbi,
        functionName: 'submitSignedNAV',
        args: [BigInt(nav), BigInt(timestamp), BigInt(nonce), sig as `0x${string}`],
      })
      await waitForTransactionReceipt(config, { hash })
      setOracleDone(true)
      refetch()
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0].slice(0, 160) : 'Failed'
      setOracleError(msg)
    } finally {
      setOraclePending(false)
    }
  }

  // NAV staleness state
  const [forceNavPending, setForceNavPending] = useState(false)
  const [forceNavError, setForceNavError] = useState<string | null>(null)
  const [forceNavDone, setForceNavDone] = useState(false)
  const { writeContractAsync: writeForceNav } = useWriteContract()

  const { data: navMeta, refetch: refetchNavMeta } = useReadContracts({
    contracts: [
      { address: vaultAddress, abi: fundVaultAbi, functionName: 'navUpdatedAt' },
      { address: vaultAddress, abi: fundVaultAbi, functionName: 'maxNavStaleness' },
    ],
    query: { enabled: !!vaultAddress, refetchInterval: 10_000 },
  })

  const navUpdatedAt = (navMeta?.[0]?.result ?? 0n) as bigint
  const maxNavStaleness = (navMeta?.[1]?.result ?? 0n) as bigint
  const nowSec = BigInt(Math.floor(Date.now() / 1000))
  const navAge = nowSec > navUpdatedAt ? nowSec - navUpdatedAt : 0n
  const navIsStale = maxNavStaleness > 0n && navAge > maxNavStaleness
  const navExpiresIn = maxNavStaleness > navAge ? maxNavStaleness - navAge : 0n

  async function handleForceRefreshNAV() {
    setForceNavError(null)
    setForceNavDone(false)
    setForceNavPending(true)
    try {
      const hash = await writeForceNav({
        address: vaultAddress,
        abi: fundVaultAbi,
        functionName: 'adminForceUpdateNAV',
        args: [navPerShare],
      })
      await waitForTransactionReceipt(config, { hash })
      setForceNavDone(true)
      refetch()
      refetchNavMeta()
    } catch (err) {
      const msg = err instanceof Error ? err.message.split('\n')[0].slice(0, 120) : 'Failed'
      setForceNavError(msg)
    } finally {
      setForceNavPending(false)
    }
  }

  // Investor whitelist
  const [newInvestor, setNewInvestor] = useState('')
  const [investorError, setInvestorError] = useState<string | null>(null)
  const [investors, setInvestors] = useState<InvestorRow[]>([])
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null)

  // NAV update
  const [newNav, setNewNav] = useState('')
  const [navError, setNavError] = useState<string | null>(null)
  const [navDone, setNavDone] = useState(false)

  // Fulfill redemption
  const [redeemAddr, setRedeemAddr] = useState('')
  const [redeemError, setRedeemError] = useState<string | null>(null)
  const [redeemDone, setRedeemDone] = useState(false)

  // Grant role write
  const { writeContract: writeGrant, data: grantTxHash, error: grantError, isPending: grantPending } = useWriteContract()
  const { isSuccess: grantConfirmed, isLoading: grantLoading } = useWaitForTransactionReceipt({ hash: grantTxHash })

  // Revoke role write
  const { writeContract: writeRevoke, data: revokeTxHash, error: revokeError, isPending: revokePending } = useWriteContract()
  const { isSuccess: revokeConfirmed } = useWaitForTransactionReceipt({ hash: revokeTxHash })

  // NAV update write
  const { writeContract: writeNav, data: navTxHash, error: navWriteError, isPending: navPending } = useWriteContract()
  const { isSuccess: navConfirmed, isLoading: navLoading } = useWaitForTransactionReceipt({ hash: navTxHash })

  // Fulfill redemption write
  const { writeContract: writeFulfill, data: fulfillTxHash, error: fulfillWriteError, isPending: fulfillPending } = useWriteContract()
  const { isSuccess: fulfillConfirmed, isLoading: fulfillLoading } = useWaitForTransactionReceipt({ hash: fulfillTxHash })

  // Exit cap write
  const [exitCapDone, setExitCapDone] = useState(false)
  const { writeContract: writeExitCap, data: exitCapTxHash, error: exitCapError, isPending: exitCapPending } = useWriteContract()
  const { isSuccess: exitCapConfirmed, isLoading: exitCapLoading } = useWaitForTransactionReceipt({ hash: exitCapTxHash })

  // Side effects
  if (grantConfirmed && newInvestor) {
    setInvestors((r) => [...r, { address: newInvestor, revoking: false }])
    setNewInvestor('')
  }
  if (revokeConfirmed) {
    setInvestors((r) => r.filter((row) => !row.revoking))
  }
  if (navConfirmed && !navDone) {
    setNavDone(true)
    refetch()
  }
  if (fulfillConfirmed && !redeemDone) {
    setRedeemDone(true)
    refetch()
  }
  if (exitCapConfirmed && !exitCapDone) {
    setExitCapDone(true)
    refetch()
  }

  function handleSetExitCap(bps: number) {
    setExitCapDone(false)
    writeExitCap({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'setMaxExitBps',
      args: [BigInt(bps)],
    })
  }

  function handleGrant() {
    setInvestorError(null)
    if (!isAddress(newInvestor)) { setInvestorError('Invalid address.'); return }
    if (investors.some((r) => r.address.toLowerCase() === newInvestor.toLowerCase())) {
      setInvestorError('Already whitelisted.')
      return
    }
    writeGrant({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'grantRole',
      args: [INVESTOR_ROLE, newInvestor as `0x${string}`],
    })
  }

  function handleRevoke(addr: string) {
    setInvestors((r) => r.map((row) => row.address === addr ? { ...row, revoking: true } : row))
    writeRevoke({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'revokeRole',
      args: [INVESTOR_ROLE, addr as `0x${string}`],
    })
    setConfirmRevoke(null)
  }

  function handleNavUpdate() {
    setNavError(null)
    setNavDone(false)
    const parsed = parseFloat(newNav)
    if (isNaN(parsed) || parsed <= 0) { setNavError('Enter a valid NAV (e.g. 1.05).'); return }
    // NAV is stored in USDC units (6 decimals), e.g. $1.05 = 1050000
    const navInUsdc = parseUnits(newNav, 6)
    writeNav({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'updateNAV',
      args: [navInUsdc],
    })
  }

  function handleFulfill() {
    setRedeemError(null)
    setRedeemDone(false)
    if (!isAddress(redeemAddr)) { setRedeemError('Invalid address.'); return }
    writeFulfill({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'fulfillRedemption',
      args: [redeemAddr as `0x${string}`],
    })
  }

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to access admin.</p>
      </PageWrap>
    )
  }

  const isGrantPending = grantPending || grantLoading
  const isNavPending = navPending || navLoading
  const isFulfillPending = fulfillPending || fulfillLoading

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Admin</h1>

      {/* ── NAV Staleness Banner ───────────────────────────────────── */}
      {maxNavStaleness > 0n && (
        <div className={`rounded p-4 flex flex-col gap-3 ${
          navIsStale
            ? 'bg-error/10 border border-error/40'
            : 'bg-surface border border-border'
        }`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex flex-col gap-0.5">
              <span className={`text-sm font-medium ${navIsStale ? 'text-error' : 'text-text'}`}>
                {navIsStale ? 'NAV is stale — deposits blocked' : 'NAV is fresh'}
              </span>
              <span className="text-xs text-muted font-mono">
                {navIsStale
                  ? `${navAge.toString()}s old · limit is ${maxNavStaleness.toString()}s`
                  : `expires in ${navExpiresIn.toString()}s · last update ${navAge.toString()}s ago`}
              </span>
            </div>
            <button
                onClick={handleForceRefreshNAV}
                disabled={forceNavPending}
                className={`px-3 py-1.5 text-xs rounded border transition-colors
                  disabled:opacity-50 disabled:cursor-not-allowed
                  ${navIsStale
                    ? 'border-error text-error hover:bg-error hover:text-white'
                    : 'border-border text-muted hover:border-accent hover:text-text'
                  }`}
              >
                {forceNavPending ? 'Refreshing...' : 'Force Refresh NAV'}
              </button>
          </div>
          {forceNavError && <p className="text-xs text-error">{forceNavError}</p>}
          {forceNavDone && <p className="text-xs text-success">NAV timestamp reset. Deposits unblocked.</p>}
        </div>
      )}

      {/* ── Oracle NAV Push ────────────────────────────────────────── */}
      <section aria-label="Oracle NAV push" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Oracle NAV Update</h2>
          <span className="px-2 py-0.5 text-xs border border-accent/40 text-accent rounded font-mono">
            Auditor signed
          </span>
        </div>
        <p className="text-xs text-muted">
          Fetches a signed NAV payload from the auditor attestation API and submits it
          to the NAVOracle contract. The EIP-712 signature is the only authorization —
          no admin role required.
        </p>
        <TxButton onClick={handleOraclePush} disabled={!oracleAddress} isPending={oraclePending}>
          {oraclePending ? 'Pushing...' : 'Fetch & Push Signed NAV'}
        </TxButton>
        {oracleError && <p role="alert" className="text-sm text-error">{oracleError}</p>}
        {oracleDone && <p className="text-sm text-success">NAV updated via oracle. Vault price refreshed.</p>}
        {!oracleAddress && (
          <p className="text-xs text-muted">Oracle address not configured (set NEXT_PUBLIC_ARC_ORACLE_ADDRESS or NEXT_PUBLIC_ORACLE_ADDRESS).</p>
        )}
      </section>

      <hr className="border-border" />

      {/* ── NAV Update ─────────────────────────────────────────────── */}
      <section aria-label="Update NAV" className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">NAV per share</h2>
        <div className="flex items-center gap-2 text-sm mb-1">
          <span className="text-muted">Current:</span>
          <span className="font-mono text-text tabular-nums">{formatNAV(navPerShare)}</span>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={newNav}
            onChange={(e) => { setNewNav(e.target.value); setNavDone(false) }}
            placeholder="1.0500"
            aria-label="New NAV value in USD"
            className={inputClass}
            disabled={isNavPending}
          />
          <TxButton onClick={handleNavUpdate} disabled={!newNav} isPending={isNavPending}>
            Update
          </TxButton>
        </div>
        {navError && <p role="alert" className="text-sm text-error">{navError}</p>}
        {navWriteError && <p role="alert" className="text-sm text-error">{navWriteError.message}</p>}
        {navDone && <p className="text-sm text-success">NAV updated to {formatNAV(navPerShare)}.</p>}
        <p className="text-xs text-muted">Max 10% change per update. Enter the new price per share in USD (e.g. 1.05).</p>
      </section>

      <hr className="border-border" />

      {/* ── Fulfill Redemptions ────────────────────────────────────── */}
      <section aria-label="Fulfill redemption" className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Fulfill redemption</h2>
        <p className="text-xs text-muted">
          Ensure the vault holds sufficient USDC before fulfilling. Payout is the NAV locked at request time.
        </p>
        <div className="flex gap-2">
          <input
            type="text"
            value={redeemAddr}
            onChange={(e) => { setRedeemAddr(e.target.value); setRedeemDone(false) }}
            placeholder="Investor 0x..."
            aria-label="Investor address"
            className={`${inputClass} font-mono`}
            disabled={isFulfillPending}
          />
          <TxButton onClick={handleFulfill} disabled={!redeemAddr} isPending={isFulfillPending}>
            Fulfill
          </TxButton>
        </div>
        {redeemError && <p role="alert" className="text-sm text-error">{redeemError}</p>}
        {fulfillWriteError && <p role="alert" className="text-sm text-error">{fulfillWriteError.message}</p>}
        {redeemDone && <p className="text-sm text-success">Redemption fulfilled. USDC sent to investor.</p>}
      </section>

      <hr className="border-border" />

      {/* ── Exit Cap ──────────────────────────────────────────────── */}
      <section aria-label="Exit cap" className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Exit cap</h2>
          <span className="text-xs font-mono text-muted">
            Current: <span className="text-text">{Number(maxExitBps) / 100}% of supply per request</span>
          </span>
        </div>
        <p className="text-xs text-muted">
          Limits how much of the total supply a single investor can redeem per request.
          Set to 100% for demos or single-investor vaults.
        </p>
        <div className="flex gap-2 flex-wrap">
          {[10, 25, 50, 100].map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => handleSetExitCap(pct * 100)}
              disabled={exitCapPending || exitCapLoading || Number(maxExitBps) === pct * 100}
              className={`px-4 py-2 text-sm rounded border transition-colors
                disabled:opacity-40 disabled:cursor-not-allowed
                ${Number(maxExitBps) === pct * 100
                  ? 'border-accent text-accent bg-accent/10'
                  : 'border-border text-muted hover:border-text hover:text-text'
                }`}
            >
              {pct}%
            </button>
          ))}
        </div>
        {exitCapError && <p role="alert" className="text-sm text-error">{exitCapError.message}</p>}
        {exitCapDone && <p className="text-sm text-success">Exit cap updated to {Number(maxExitBps) / 100}%.</p>}
      </section>

      <hr className="border-border" />

      {/* ── Investor Whitelist ─────────────────────────────────────── */}
      <section aria-label="Add investor" className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Investor whitelist</h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={newInvestor}
            onChange={(e) => setNewInvestor(e.target.value)}
            placeholder="0x..."
            aria-label="Investor address"
            className={`${inputClass} font-mono`}
            disabled={isGrantPending}
          />
          <TxButton onClick={handleGrant} disabled={!newInvestor} isPending={isGrantPending}>
            Add
          </TxButton>
        </div>
        {investorError && <p role="alert" className="text-sm text-error">{investorError}</p>}
        {grantError && <p role="alert" className="text-sm text-error">{grantError.message}</p>}
      </section>

      {investors.length === 0 ? (
        <p className="text-sm text-muted">No investors added this session. Whitelist is managed on-chain.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {investors.map((row) => (
            <div
              key={row.address}
              className="flex items-center justify-between p-3 bg-surface border border-border rounded"
            >
              <a
                href={`https://testnet.arcscan.app/address/${row.address}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Wallet address ${row.address}`}
                className="font-mono text-sm text-text hover:text-accent transition-colors"
              >
                {truncateAddress(row.address)}
              </a>
              {confirmRevoke === row.address ? (
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted">Revoke?</span>
                  <button
                    onClick={() => handleRevoke(row.address)}
                    disabled={revokePending}
                    className="text-error hover:text-text transition-colors focus:outline-none"
                  >
                    {revokePending && row.revoking ? 'Revoking...' : 'Yes'}
                  </button>
                  <button
                    onClick={() => setConfirmRevoke(null)}
                    className="text-muted hover:text-text transition-colors focus:outline-none"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => setConfirmRevoke(row.address)}
                  className="text-sm text-muted hover:text-error transition-colors focus:outline-none"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
          {revokeError && <p role="alert" className="text-sm text-error">{revokeError.message}</p>}
        </div>
      )}
    </PageWrap>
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
