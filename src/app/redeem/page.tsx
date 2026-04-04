'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { useProtocol } from '@/hooks/useProtocol'
import { AmountInput } from '@/components/AmountInput'
import { TxButton } from '@/components/TxButton'
import { formatUSDCRaw, parseUSDC, POOL_ADDRESS, ABUSDC_ADDRESS, poolAbi, erc20Abi } from '@/lib/contracts'

export default function RedeemPage() {
  const { address, isHedgeFund, abusdcBalance, isLoading, refetch } = useProtocol()
  const router = useRouter()
  const [amount, setAmount] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [redeemDone, setRedeemDone] = useState(false)

  const { writeContract: writeApprove, data: approveTxHash, error: approveError } = useWriteContract()
  const { isSuccess: approveConfirmed } = useWaitForTransactionReceipt({ hash: approveTxHash })

  const { writeContract: writeRedeem, data: redeemTxHash, error: redeemError, isPending: redeemPending } = useWriteContract()
  const { isSuccess: redeemConfirmed, isLoading: redeemLoading } = useWaitForTransactionReceipt({ hash: redeemTxHash })

  const parsedAmount = parseUSDC(amount)
  const maxAmount = formatUSDCRaw(abusdcBalance)
  const canRedeem = parsedAmount > 0n && parsedAmount <= abusdcBalance

  const isPending = redeemPending || redeemLoading || (!!approveTxHash && !approveConfirmed)

  async function handleRedeem() {
    setError(null)
    // Approve abUSDC spend, then redeem
    writeApprove({
      address: ABUSDC_ADDRESS,
      abi: erc20Abi,
      functionName: 'approve',
      args: [POOL_ADDRESS, parsedAmount],
    })
  }

  // After approve confirmed, trigger redeem
  if (approveConfirmed && !redeemTxHash && !redeemError) {
    writeRedeem({
      address: POOL_ADDRESS,
      abi: poolAbi,
      functionName: 'redeem',
      args: [parsedAmount],
    })
  }

  if (redeemConfirmed && !redeemDone) {
    setRedeemDone(true)
    refetch()
  }

  const txError = approveError?.message ?? redeemError?.message ?? null

  // Not connected
  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to redeem.</p>
      </PageWrap>
    )
  }

  // Not loading, not a hedge fund
  if (!isLoading && !isHedgeFund) {
    return (
      <PageWrap>
        <div className="p-4 border border-border rounded bg-surface">
          <p className="text-sm text-muted">
            Your wallet is not approved for redemption. Contact ABRAND admin.
          </p>
        </div>
      </PageWrap>
    )
  }

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Redeem abUSDC</h1>

      <section aria-label="Redeem abUSDC">
        <form
          aria-label="Redeem form"
          onSubmit={(e) => { e.preventDefault(); if (canRedeem && !isPending) handleRedeem() }}
          className="flex flex-col gap-6"
        >
          {/* Balance */}
          <div className="text-sm">
            <span className="text-muted">
              abUSDC balance:{' '}
              <span className="font-mono text-text tabular-nums">
                {isLoading ? '...' : formatUSDCRaw(abusdcBalance)}
              </span>
            </span>
          </div>

          {/* Zero state */}
          {!isLoading && abusdcBalance === 0n && (
            <div className="p-4 border border-border rounded bg-surface">
              <p className="text-sm text-muted">
                You have 0 abUSDC. To acquire shares,{' '}
                <a
                  href="mailto:hello@abrand.xyz"
                  className="text-accent hover:underline"
                >
                  contact the ABRAND team
                </a>
                .
              </p>
            </div>
          )}

          {abusdcBalance > 0n && (
            <>
              <AmountInput
                label="Amount"
                value={amount}
                onChange={setAmount}
                max={maxAmount}
                disabled={isPending || redeemDone}
                symbol="abUSDC"
              />

              {amount && parsedAmount > 0n && (
                <p className="text-sm text-muted">
                  You will receive{' '}
                  <span className="font-mono text-text tabular-nums">{amount}</span> USDC
                </p>
              )}

              {(txError ?? error) && (
                <p role="alert" className="text-sm text-error">
                  {txError ?? error}
                </p>
              )}

              <output aria-live="polite" role="status" className="text-sm">
                {redeemDone && (
                  <span className="text-success">
                    {amount} USDC received. Ready to convert to USD.
                  </span>
                )}
              </output>

              {redeemDone ? (
                <button
                  type="button"
                  onClick={() => router.push('/convert')}
                  className="w-full min-h-[44px] px-4 py-3 bg-accent text-white text-sm font-medium rounded
                    hover:bg-[#1e63b5] transition-colors
                    focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
                >
                  Convert to USD
                </button>
              ) : (
                <TxButton
                  onClick={handleRedeem}
                  disabled={!canRedeem}
                  isPending={isPending}
                >
                  {isPending ? 'Redeeming...' : 'Redeem'}
                </TxButton>
              )}
            </>
          )}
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
