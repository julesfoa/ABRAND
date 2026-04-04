'use client'

import Link from 'next/link'
import { ConnectButton } from '@rainbow-me/rainbowkit'
import { useProtocol } from '@/hooks/useProtocol'
import { formatUSDC } from '@/lib/contracts'

export function Navbar() {
  const { totalLiquidity, isHedgeFund, isAdmin, address } = useProtocol()

  return (
    <header
      role="banner"
      className="w-full h-16 bg-surface border-b border-border flex items-center px-6"
    >
      <div className="flex-1">
        <Link href="/" className="text-text font-semibold text-lg tracking-tight">
          ABRAND
        </Link>
      </div>

      {/* pool stat — center */}
      <div className="flex-1 flex justify-center">
        <span className="text-sm text-muted font-mono tabular-nums">
          {totalLiquidity > 0n ? (
            <span className="text-text">{formatUSDC(totalLiquidity)} USDC</span>
          ) : (
            <span>Pool</span>
          )}
        </span>
      </div>

      {/* nav + wallet — right */}
      <div className="flex-1 flex items-center justify-end gap-4">
        {address && (
          <nav className="flex items-center gap-4 text-sm">
            <Link href="/deposit" className="text-muted hover:text-text transition-colors">
              Deposit
            </Link>
            {isHedgeFund && (
              <Link href="/redeem" className="text-muted hover:text-text transition-colors">
                Redeem
              </Link>
            )}
            {isAdmin && (
              <Link href="/admin" className="text-muted hover:text-text transition-colors">
                Admin
              </Link>
            )}
          </nav>
        )}
        <ConnectButton
          accountStatus="address"
          chainStatus="icon"
          showBalance={false}
        />
      </div>
    </header>
  )
}
