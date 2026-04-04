'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useProtocol } from '@/hooks/useProtocol'
import { formatUSDC } from '@/lib/contracts'

export default function Home() {
  const { address, isHedgeFund, isAdmin, totalLiquidity, isLoading } = useProtocol()
  const router = useRouter()

  // Role-based redirect after connect
  useEffect(() => {
    if (!address || isLoading) return
    if (isAdmin) {
      router.push('/admin')
    } else if (isHedgeFund) {
      router.push('/redeem')
    } else {
      router.push('/deposit')
    }
  }, [address, isHedgeFund, isAdmin, isLoading, router])

  return (
    <div className="flex flex-col min-h-[calc(100vh-64px)]">
      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <h1 className="text-6xl font-bold tracking-tight text-text mb-4">ABRAND</h1>
        <p className="text-xl text-muted mb-12 max-w-md">
          Institutional liquidity, onchain.
        </p>

        {/* Pool stat */}
        <div className="mb-12">
          {totalLiquidity > 0n ? (
            <div className="flex flex-col items-center gap-1">
              <span className="text-4xl font-mono tabular-nums font-semibold text-text">
                {formatUSDC(totalLiquidity)}
              </span>
              <span className="text-sm text-muted">USDC in pool</span>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">
              <span className="text-4xl font-mono tabular-nums font-semibold text-muted">
                $—
              </span>
              <span className="text-sm text-muted">USDC in pool</span>
            </div>
          )}
        </div>

        <ConnectButton label="Connect Wallet" />
      </section>

      {/* How it works */}
      <section
        aria-label="How it works"
        className="border-t border-border px-6 py-16"
      >
        <div className="max-w-3xl mx-auto">
          <h2 className="text-xs font-semibold text-muted mb-8 text-center uppercase tracking-widest">
            How it works
          </h2>
          <div className="flex flex-col md:flex-row items-start md:items-center gap-8 md:gap-0 justify-between">
            <Step
              n="1"
              title="Deposit USDC"
              body="Connect your wallet and deposit any amount. No minimum. No KYC."
            />
            <Arrow />
            <Step
              n="2"
              title="Receive abUSDC"
              body="You get abUSDC 1:1. Your receipt token — freely transferable."
            />
            <Arrow />
            <Step
              n="3"
              title="Hedge funds redeem"
              body="Approved funds redeem abUSDC for USDC, then wire to USD via Bridge.xyz."
            />
          </div>
        </div>
      </section>
    </div>
  )
}

function Step({ n, title, body }: { n: string; title: string; body: string }) {
  return (
    <div className="flex-1 flex flex-col gap-2 max-w-xs">
      <span className="text-sm font-mono text-accent">{n}.</span>
      <h3 className="text-base font-semibold text-text">{title}</h3>
      <p className="text-sm text-muted leading-relaxed">{body}</p>
    </div>
  )
}

function Arrow() {
  return (
    <span className="hidden md:block text-border text-2xl px-4">{'→'}</span>
  )
}
