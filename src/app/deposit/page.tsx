'use client'

import { useProtocol } from '@/hooks/useProtocol'
import { useDepositFlow } from '@/hooks/useDepositFlow'
import { AmountInput } from '@/components/AmountInput'
import { TxButton } from '@/components/TxButton'
import { StepIndicator } from '@/components/StepIndicator'
import { formatUSDCRaw, parseUSDC } from '@/lib/contracts'

export default function DepositPage() {
  const { address, usdcBalance, abusdcBalance, isLoading, refetch } = useProtocol()
  const flow = useDepositFlow()

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to deposit.</p>
      </PageWrap>
    )
  }

  const maxAmount = formatUSDCRaw(usdcBalance)
  const parsedAmount = parseUSDC(flow.amount)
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
              USDC balance:{' '}
              <span className="font-mono text-text tabular-nums">
                {isLoading ? '...' : formatUSDCRaw(usdcBalance)}
              </span>
            </span>
            <span className="text-muted">
              abUSDC:{' '}
              <span
                className={`font-mono tabular-nums transition-colors duration-500
                  ${isDone ? 'text-success' : 'text-text'}`}
              >
                {isLoading ? '...' : formatUSDCRaw(abusdcBalance)}
              </span>
            </span>
          </div>

          {/* Amount */}
          <AmountInput
            label="Amount"
            value={flow.amount}
            onChange={flow.setAmount}
            max={maxAmount}
            disabled={flow.isPending || isDone}
          />

          {/* Preview */}
          {flow.amount && parsedAmount > 0n && (
            <p className="text-sm text-muted">
              You will receive{' '}
              <span className="font-mono text-text tabular-nums">{flow.amount}</span> abUSDC
            </p>
          )}

          {/* Trust copy */}
          <p className="text-xs text-muted leading-relaxed">
            abUSDC represents your pool position. Freely transferable, redeemable by approved hedge funds.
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
          <p className="text-xs text-muted">Two steps required — standard for ERC-20 tokens.</p>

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
                Deposit confirmed. You now hold {formatUSDCRaw(abusdcBalance)} abUSDC.
              </span>
            )}
          </output>

          {/* Button */}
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
