'use client'

import { useReadContract } from 'wagmi'
import { useProtocol } from '@/hooks/useProtocol'
import { useDepositFlow } from '@/hooks/useDepositFlow'
import { AmountInput } from '@/components/AmountInput'
import { TxButton } from '@/components/TxButton'
import { StepIndicator } from '@/components/StepIndicator'
import {
  formatUSDCRaw,
  formatShares,
  formatNAV,
  parseUSDC,
  VAULT_ADDRESS,
  fundVaultAbi,
} from '@/lib/contracts'

export default function DepositPage() {
  const { address, usdcBalance, shareBalance, navPerShare, isInvestor, isLoading, refetch } = useProtocol()
  const flow = useDepositFlow()

  // Live share preview: how many shares will I get for this USDC amount?
  const parsedAmount = parseUSDC(flow.amount)
  const { data: sharesPreview } = useReadContract({
    address: VAULT_ADDRESS,
    abi: fundVaultAbi,
    functionName: 'convertToShares',
    args: [parsedAmount],
    query: { enabled: parsedAmount > 0n && !!VAULT_ADDRESS },
  })

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to deposit.</p>
      </PageWrap>
    )
  }

  if (!isLoading && !isInvestor) {
    return (
      <PageWrap>
        <div className="p-4 border border-border rounded bg-surface">
          <p className="text-sm text-muted">
            Your wallet is not whitelisted for deposits. Contact the ABRAND admin.
          </p>
        </div>
      </PageWrap>
    )
  }

  const maxAmount = formatUSDCRaw(usdcBalance)
  const canDeposit = parsedAmount > 0n && parsedAmount <= usdcBalance
  const isDone = flow.state === 'DONE'

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Deposit USDC</h1>

      <section aria-label="Deposit USDC">
        <form
          aria-label="Deposit form"
          onSubmit={(e) => {
            e.preventDefault()
            if (canDeposit && !flow.isPending && !isDone) flow.startDeposit()
          }}
          className="flex flex-col gap-6"
        >
          {/* Balances */}
          <div className="flex justify-between text-sm">
            <span className="text-muted">
              USDC:{' '}
              <span className="font-mono text-text tabular-nums">
                {isLoading ? '...' : formatUSDCRaw(usdcBalance)}
              </span>
            </span>
            <span className="text-muted">
              Shares:{' '}
              <span
                className={`font-mono tabular-nums transition-colors duration-500
                  ${isDone ? 'text-success' : 'text-text'}`}
              >
                {isLoading ? '...' : formatShares(shareBalance)}
              </span>
            </span>
          </div>

          {/* NAV */}
          <div className="flex items-center gap-2 text-xs text-muted">
            <span>Current NAV</span>
            <span className="font-mono text-text tabular-nums">{formatNAV(navPerShare)}</span>
            <span>/ share</span>
          </div>

          {/* Amount input */}
          <AmountInput
            label="USDC amount"
            value={flow.amount}
            onChange={flow.setAmount}
            max={maxAmount}
            disabled={flow.isPending || isDone}
          />

          {/* Share preview */}
          {sharesPreview !== undefined && parsedAmount > 0n && (
            <p className="text-sm text-muted">
              You will receive{' '}
              <span className="font-mono text-text tabular-nums">{formatShares(sharesPreview)}</span>{' '}
              shares at NAV {formatNAV(navPerShare)}
            </p>
          )}

          {/* Trust copy */}
          <p className="text-xs text-muted leading-relaxed">
            Shares are ERC4626 vault tokens representing a proportional claim on the fund. NAV
            appreciates as the fund generates returns.
          </p>

          {/* Step indicator */}
          <StepIndicator
            steps={[
              {
                label: 'Approve USDC',
                done: ['APPROVE_CONFIRMED', 'DEPOSITING', 'DONE'].includes(flow.state),
                active: ['IDLE', 'APPROVING', 'APPROVE_FAILED'].includes(flow.state),
              },
              {
                label: 'Deposit',
                done: flow.state === 'DONE',
                active: ['APPROVE_CONFIRMED', 'DEPOSITING', 'DEPOSIT_FAILED'].includes(flow.state),
              },
            ]}
          />
          <p className="text-xs text-muted">Two transactions required — standard ERC-20 approval flow.</p>

          {/* Error */}
          {flow.error && (
            <p role="alert" className="text-sm text-error">
              {flow.error}
            </p>
          )}

          {/* TX status */}
          <output aria-live="polite" role="status" className="text-sm">
            {isDone && (
              <span className="text-success">
                Deposit confirmed. You now hold {formatShares(shareBalance)} shares.
              </span>
            )}
          </output>

          {isDone ? (
            <button
              type="button"
              onClick={() => { flow.reset(); refetch() }}
              className="w-full min-h-[44px] px-4 py-3 border border-accent text-accent text-sm rounded
                hover:bg-accent hover:text-white transition-colors
                focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg"
            >
              Deposit more
            </button>
          ) : (
            <TxButton
              onClick={flow.startDeposit}
              disabled={!canDeposit}
              isPending={flow.isPending}
            >
              {flow.buttonLabel}
            </TxButton>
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
