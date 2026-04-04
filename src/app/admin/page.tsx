'use client'

import { useState } from 'react'
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { isAddress, parseUnits } from 'viem'
import { useProtocol } from '@/hooks/useProtocol'
import { TxButton } from '@/components/TxButton'
import {
  truncateAddress,
  formatNAV,
  VAULT_ADDRESS,
  INVESTOR_ROLE,
  fundVaultAbi,
} from '@/lib/contracts'

interface InvestorRow {
  address: string
  revoking: boolean
}

export default function AdminPage() {
  const { address, isAdmin, isManager, navPerShare, isLoading, refetch } = useProtocol()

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

  function handleGrant() {
    setInvestorError(null)
    if (!isAddress(newInvestor)) { setInvestorError('Invalid address.'); return }
    if (investors.some((r) => r.address.toLowerCase() === newInvestor.toLowerCase())) {
      setInvestorError('Already whitelisted.')
      return
    }
    writeGrant({
      address: VAULT_ADDRESS,
      abi: fundVaultAbi,
      functionName: 'grantRole',
      args: [INVESTOR_ROLE, newInvestor as `0x${string}`],
    })
  }

  function handleRevoke(addr: string) {
    setInvestors((r) => r.map((row) => row.address === addr ? { ...row, revoking: true } : row))
    writeRevoke({
      address: VAULT_ADDRESS,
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
      address: VAULT_ADDRESS,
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
      address: VAULT_ADDRESS,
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

  if (!isLoading && !isAdmin && !isManager) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Access denied. Admin or manager only.</p>
      </PageWrap>
    )
  }

  const isGrantPending = grantPending || grantLoading
  const isNavPending = navPending || navLoading
  const isFulfillPending = fulfillPending || fulfillLoading

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Admin</h1>

      {/* ── NAV Update ─────────────────────────────────────────────── */}
      {(isAdmin || isManager) && (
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
      )}

      <hr className="border-border" />

      {/* ── Fulfill Redemptions ────────────────────────────────────── */}
      {(isAdmin || isManager) && (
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
      )}

      {isAdmin && <hr className="border-border" />}

      {/* ── Investor Whitelist ─────────────────────────────────────── */}
      {isAdmin && (
        <>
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
                    href={`https://sepolia.basescan.org/address/${row.address}`}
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
        </>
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
