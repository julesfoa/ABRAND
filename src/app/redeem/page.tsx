'use client'

import { useReadContract } from 'wagmi'
import { useRouter } from 'next/navigation'
import { useProtocol } from '@/hooks/useProtocol'
import { useRedeemFlow } from '@/hooks/useRedeemFlow'
import { AmountInput } from '@/components/AmountInput'
import { TxButton } from '@/components/TxButton'
import {
  formatShares,
  formatUSDCRaw,
  parseShares,
  VAULT_ADDRESS,
  fundVaultAbi,
} from '@/lib/contracts'

export default function RedeemPage() {
  const {
    address,
    shareBalance,
    navPerShare,
    hasPendingRedemption,
    pendingShares,
    pendingNavAtRequest,
    isLoading,
    refetch,
  } = useProtocol()
  const router = useRouter()
  const flow = useRedeemFlow()

  const parsedAmount = parseShares(flow.amount)

  // Preview: how much USDC will I get for these shares?
  const { data: usdcPreview } = useReadContract({
    address: VAULT_ADDRESS,
    abi: fundVaultAbi,
    functionName: 'convertToAssets',
    args: [parsedAmount],
    query: { enabled: parsedAmount > 0n && !!VAULT_ADDRESS },
  })

  // Pending redemption payout
  const pendingPayout = pendingShares > 0n
    ? (Number(pendingShares) * Number(pendingNavAtRequest)) / 1e18
    : 0

  const maxAmount = formatShares(shareBalance)
  const canRequest = parsedAmount > 0n && parsedAmount <= shareBalance && !hasPendingRedemption

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to redeem.</p>
      </PageWrap>
    )
  }

  // Show pending redemption state (already queued)
  if (!isLoading && (hasPendingRedemption || flow.isQueued)) {
    const shares = hasPendingRedemption ? pendingShares : parseShares(flow.amount)
    const payout = hasPendingRedemption
      ? pendingPayout
      : usdcPreview ? Number(usdcPreview) / 1e6 : 0

    return (
      <PageWrap>
        <h1 className="text-2xl font-semibold text-text mb-8">Redemption Queued</h1>

        <div className="p-4 border border-accent/30 rounded bg-surface flex flex-col gap-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted">Shares queued</span>
            <span className="font-mono text-text tabular-nums">{formatShares(shares)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted">Expected USDC</span>
            <span className="font-mono text-text tabular-nums">
              {payout.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <p className="text-xs text-muted mt-1">
            Waiting for the fund manager to fulfill your redemption. NAV is locked at request time.
          </p>
        </div>

        {flow.error && (
          <p role="alert" className="text-sm text-error">{flow.error}</p>
        )}

        <button
          type="button"
          onClick={() => { flow.cancelRequest(); refetch() }}
          disabled={flow.isPending}
          className="w-full min-h-[44px] px-4 py-3 border border-border text-muted text-sm rounded
            hover:border-error hover:text-error transition-colors
            disabled:opacity-50 disabled:cursor-not-allowed
            focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
        >
          {flow.isPending ? 'Cancelling...' : 'Cancel Redemption'}
        </button>

        {flow.state === 'CANCELLED' && (
          <p className="text-sm text-success">Redemption cancelled. Shares returned.</p>
        )}
      </PageWrap>
    )
  }

  // No shares state
  if (!isLoading && shareBalance === 0n) {
    return (
      <PageWrap>
        <h1 className="text-2xl font-semibold text-text mb-8">Redeem Shares</h1>
        <div className="p-4 border border-border rounded bg-surface">
          <p className="text-sm text-muted">
            You have no shares.{' '}
            <a href="/deposit" className="text-accent hover:underline">
              Deposit USDC
            </a>{' '}
            to receive shares, or{' '}
            <a href="mailto:hello@abrand.xyz" className="text-accent hover:underline">
              contact the ABRAND team
            </a>
            .
          </p>
        </div>
      </PageWrap>
    )
  }

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Redeem Shares</h1>

      <section aria-label="Redeem shares">
        <form
          aria-label="Redeem form"
          onSubmit={(e) => { e.preventDefault(); if (canRequest && !flow.isPending) flow.startRequest() }}
          className="flex flex-col gap-6"
        >
          {/* Balances */}
          <div className="flex justify-between text-sm">
            <span className="text-muted">
              Shares:{' '}
              <span className="font-mono text-text tabular-nums">
                {isLoading ? '...' : formatShares(shareBalance)}
              </span>
            </span>
            <span className="text-muted">
              NAV:{' '}
              <span className="font-mono text-text tabular-nums">
                {(Number(navPerShare) / 1e6).toFixed(4)}
              </span>
            </span>
          </div>

          <AmountInput
            label="Shares to redeem"
            value={flow.amount}
            onChange={flow.setAmount}
            max={maxAmount}
            disabled={flow.isPending}
            symbol="shares"
          />

          {usdcPreview !== undefined && parsedAmount > 0n && (
            <p className="text-sm text-muted">
              You will receive{' '}
              <span className="font-mono text-text tabular-nums">
                {formatUSDCRaw(usdcPreview)}
              </span>{' '}
              USDC at current NAV
            </p>
          )}

          <div className="p-3 border border-border rounded bg-surface text-xs text-muted leading-relaxed">
            Redemptions are processed by the fund manager. NAV is locked at the time of your
            request — you know your exact payout before confirming.
          </div>

          {flow.error && (
            <p role="alert" className="text-sm text-error">{flow.error}</p>
          )}

          <TxButton
            onClick={flow.startRequest}
            disabled={!canRequest}
            isPending={flow.isPending}
          >
            {flow.isPending ? 'Requesting...' : 'Request Redemption'}
          </TxButton>
        </form>
      </section>
    </PageWrap>
  )
}

function PageWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex justify-center px-4 py-16">
      <div className="w-full max-w-[480px] flex flex-col gap-6">
        {children}
      </div>
    </div>
  )
}
