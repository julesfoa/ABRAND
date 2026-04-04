'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useProtocol } from '@/hooks/useProtocol'
import { formatUSDC, formatNAV } from '@/lib/contracts'

export default function Home() {
  const { address, isAdmin, isManager, totalAssets, navPerShare, isLoading } = useProtocol()
  const router = useRouter()

  useEffect(() => {
    if (!address || isLoading) return
    if (isAdmin || isManager) {
      router.push('/admin')
    } else {
      router.push('/deposit')
    }
  }, [address, isAdmin, isManager, isLoading, router])

  return (
    <div className="flex flex-col min-h-[calc(100vh-64px)]">
      {/* Hero */}
      <section className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <h1 className="text-6xl font-bold tracking-tight text-text mb-4">ABRAND</h1>
        <p className="text-xl text-muted mb-12 max-w-md">
          Institutional liquidity, onchain.
        </p>

        {/* Stats */}
        <div className="flex gap-12 mb-12">
          <div className="flex flex-col items-center gap-1">
            <span className="text-4xl font-mono tabular-nums font-semibold text-text">
              {totalAssets > 0n ? formatUSDC(totalAssets) : '$—'}
            </span>
            <span className="text-sm text-muted">AUM</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <span className="text-4xl font-mono tabular-nums font-semibold text-text">
              {navPerShare > 0n ? formatNAV(navPerShare) : '$—'}
            </span>
            <span className="text-sm text-muted">NAV / share</span>
          </div>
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
              body="Whitelisted investors deposit USDC and receive ERC4626 vault shares priced at the current NAV."
            />
            <Arrow />
            <Step
              n="2"
              title="NAV appreciates"
              body="The fund manager deploys capital offchain. NAV is updated onchain as returns come in."
            />
            <Arrow />
            <Step
              n="3"
              title="Redeem for USDC"
              body="Request a redemption at the current NAV. The manager fulfills it onchain, then Bridge.xyz wires USD to your bank."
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
