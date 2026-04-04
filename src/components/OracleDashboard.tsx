'use client'

import { useState, useEffect } from 'react'
import { formatNAV } from '@/lib/contracts'

interface OracleNode {
  name: string
  nav: string
  timestamp: string
  txHash: string
  status: 'responded' | 'awaiting'
}

const ORACLE_NODES: OracleNode[] = [
  { name: 'ABRAND Auditor',   nav: '1.04872', timestamp: '2 min ago',  txHash: '0x3f4a…c8d1', status: 'responded' },
  { name: 'Chainlink Node A', nav: '1.04871', timestamp: '2 min ago',  txHash: '0x9b2e…7f3c', status: 'responded' },
  { name: 'Chainlink Node B', nav: '1.04873', timestamp: '3 min ago',  txHash: '0x1d8c…4a92', status: 'responded' },
  { name: 'Chainlink Node C', nav: '',        timestamp: '',            txHash: '',             status: 'awaiting'  },
]

const LAST_UPDATED_S = 120 // seconds ago, used as base for countdown
const HEARTBEAT_S    = 3600

interface Props {
  navPerShare?: bigint
}

export function OracleDashboard({ navPerShare }: Props) {
  const [elapsed, setElapsed] = useState(LAST_UPDATED_S)

  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const nextUpdate = Math.max(0, HEARTBEAT_S - elapsed)
  const mm = String(Math.floor(nextUpdate / 60)).padStart(2, '0')
  const ss = String(nextUpdate % 60).padStart(2, '0')

  const displayNAV = navPerShare
    ? formatNAV(navPerShare)
    : '$1.04872'

  const lastUpdatedLabel = elapsed < 60
    ? `${elapsed}s ago`
    : elapsed < 3600
    ? `${Math.floor(elapsed / 60)}m ago`
    : `${Math.floor(elapsed / 3600)}h ago`

  const respondedCount = ORACLE_NODES.filter((n) => n.status === 'responded').length
  const totalCount = ORACLE_NODES.length

  return (
    <div className="border-t border-border pt-8 mt-2 flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-muted">NAV Oracle</p>
        <span className="px-2 py-0.5 text-xs border border-accent/40 text-accent rounded font-mono">
          Chainlink Functions
        </span>
      </div>

      {/* Current answer + trigger params */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-border rounded overflow-hidden">
        {/* Current NAV */}
        <div className="bg-surface px-5 py-4 flex flex-col gap-1 sm:col-span-1">
          <span className="text-xs text-muted uppercase tracking-wider">Current Answer</span>
          <span className="text-3xl font-mono tabular-nums font-bold text-text">
            {displayNAV}
          </span>
          <span className="text-xs text-muted">NAV per share</span>
        </div>

        {/* Trigger params */}
        <div className="bg-surface px-5 py-4 flex flex-col gap-3">
          <span className="text-xs text-muted uppercase tracking-wider">Trigger Parameters</span>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">Deviation Threshold</span>
              <span className="text-xs font-mono text-text">0.5%</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted">Heartbeat</span>
              <span className="text-xs font-mono text-text">1h</span>
            </div>
          </div>
        </div>

        {/* Next update countdown */}
        <div className="bg-surface px-5 py-4 flex flex-col gap-1">
          <span className="text-xs text-muted uppercase tracking-wider">Next Update</span>
          <span className="text-2xl font-mono tabular-nums font-bold text-accent">
            {mm}:{ss}
          </span>
          <span className="text-xs text-muted">Last updated {lastUpdatedLabel}</span>
        </div>
      </div>

      {/* Oracle node grid */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-xs uppercase tracking-wider text-muted">Oracle Nodes</p>
          <span className="text-xs font-mono text-muted">
            <span className="text-text">{respondedCount}</span>/{totalCount} responded
            <span className="text-muted ml-1">(min 3)</span>
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ORACLE_NODES.map((node) => (
            <div
              key={node.name}
              className="bg-surface border border-border rounded px-3 py-2.5 flex flex-col gap-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                    node.status === 'responded' ? 'bg-success' : 'bg-yellow-500'
                  }`}
                />
                <span className="text-xs text-muted truncate">{node.name}</span>
              </div>
              {node.status === 'responded' ? (
                <span className="text-xs font-mono text-text">${node.nav}</span>
              ) : (
                <span className="text-xs text-yellow-500">Awaiting...</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Oracle responses table */}
      <div className="flex flex-col gap-2">
        <p className="text-xs uppercase tracking-wider text-muted">Oracle Responses</p>
        <div className="bg-surface rounded border border-border overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left px-4 py-2.5 text-muted font-normal">Node</th>
                <th className="text-right px-4 py-2.5 text-muted font-normal">NAV / Share</th>
                <th className="text-right px-4 py-2.5 text-muted font-normal hidden sm:table-cell">Updated</th>
                <th className="text-right px-4 py-2.5 text-muted font-normal hidden sm:table-cell">Tx</th>
              </tr>
            </thead>
            <tbody>
              {ORACLE_NODES.filter((n) => n.status === 'responded').map((node, i) => (
                <tr
                  key={node.name}
                  className={`border-b border-border last:border-0 ${i % 2 === 0 ? '' : 'bg-bg/40'}`}
                >
                  <td className="px-4 py-2.5 text-text font-medium">{node.name}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-text tabular-nums">
                    ${node.nav}
                  </td>
                  <td className="px-4 py-2.5 text-right text-muted hidden sm:table-cell">
                    {node.timestamp}
                  </td>
                  <td className="px-4 py-2.5 text-right hidden sm:table-cell">
                    <span className="font-mono text-accent hover:underline cursor-pointer">
                      {node.txHash}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* How it works */}
      <div className="border-l-2 border-accent/30 pl-4 flex flex-col gap-1">
        <p className="text-xs text-muted leading-relaxed">
          NAV is computed off-chain by a licensed auditor and signed via{' '}
          <span className="text-text font-medium">EIP-712</span>. Chainlink Functions
          verifies the signature and writes the result onchain. The vault references this
          oracle to price deposits and redemptions. Minimum of 3 oracle nodes must agree
          within{' '}
          <span className="text-text font-medium">0.5%</span> deviation before the answer
          is accepted.
        </p>
      </div>
    </div>
  )
}
