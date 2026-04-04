'use client'

import { useState } from 'react'
import { useWriteContract, useWaitForTransactionReceipt, useReadContract } from 'wagmi'
import { isAddress } from 'viem'
import { useProtocol } from '@/hooks/useProtocol'
import { TxButton } from '@/components/TxButton'
import { truncateAddress, ACCESS_REGISTRY_ADDRESS, accessRegistryAbi } from '@/lib/contracts'

interface HedgeFundRow {
  address: string
  removing: boolean
}

export default function AdminPage() {
  const { address, isAdmin, isLoading } = useProtocol()
  const [newAddress, setNewAddress] = useState('')
  const [inputError, setInputError] = useState<string | null>(null)
  const [rows, setRows] = useState<HedgeFundRow[]>([])
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)

  const { writeContract: writeAdd, data: addTxHash, error: addError, isPending: addPending } = useWriteContract()
  const { isSuccess: addConfirmed, isLoading: addLoading } = useWaitForTransactionReceipt({ hash: addTxHash })

  const { writeContract: writeRemove, data: removeTxHash, error: removeError, isPending: removePending } = useWriteContract()
  const { isSuccess: removeConfirmed } = useWaitForTransactionReceipt({ hash: removeTxHash })

  if (addConfirmed && newAddress) {
    setRows((r) => [...r, { address: newAddress, removing: false }])
    setNewAddress('')
  }

  function handleAdd() {
    setInputError(null)
    if (!isAddress(newAddress)) {
      setInputError('Invalid Ethereum address.')
      return
    }
    if (rows.some((r) => r.address.toLowerCase() === newAddress.toLowerCase())) {
      setInputError('Already whitelisted.')
      return
    }
    writeAdd({
      address: ACCESS_REGISTRY_ADDRESS,
      abi: accessRegistryAbi,
      functionName: 'addHedgeFund',
      args: [newAddress as `0x${string}`],
    })
  }

  function handleRemove(addr: string) {
    setRows((r) => r.map((row) => row.address === addr ? { ...row, removing: true } : row))
    writeRemove({
      address: ACCESS_REGISTRY_ADDRESS,
      abi: accessRegistryAbi,
      functionName: 'removeHedgeFund',
      args: [addr as `0x${string}`],
    })
    setConfirmRemove(null)
  }

  if (removeConfirmed) {
    setRows((r) => r.filter((row) => !row.removing))
  }

  if (!address) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Connect your wallet to access admin.</p>
      </PageWrap>
    )
  }

  if (!isLoading && !isAdmin) {
    return (
      <PageWrap>
        <p className="text-muted text-sm">Access denied. Admin only.</p>
      </PageWrap>
    )
  }

  const isAddPending = addPending || addLoading
  const isRemovePending = removePending

  return (
    <PageWrap>
      <h1 className="text-2xl font-semibold text-text mb-8">Admin</h1>

      {/* Add hedge fund */}
      <section aria-label="Add hedge fund" className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Add hedge fund</h2>

        <div className="flex gap-2">
          <input
            type="text"
            value={newAddress}
            onChange={(e) => setNewAddress(e.target.value)}
            placeholder="0x..."
            aria-label="Ethereum address"
            className="flex-1 bg-surface border border-border rounded px-4 py-3 text-text text-sm font-mono outline-none
              focus:border-accent focus:ring-2 focus:ring-accent focus:ring-offset-2 focus:ring-offset-bg
              placeholder:text-muted disabled:opacity-50"
            disabled={isAddPending}
          />
          <TxButton
            onClick={handleAdd}
            disabled={!newAddress}
            isPending={isAddPending}
          >
            Add
          </TxButton>
        </div>

        {inputError && <p role="alert" className="text-sm text-error">{inputError}</p>}
        {addError && <p role="alert" className="text-sm text-error">{addError.message}</p>}
      </section>

      <hr className="border-border" />

      {/* Whitelist table */}
      <section aria-label="Whitelist" className="flex flex-col gap-4">
        <h2 className="text-sm font-medium text-muted uppercase tracking-wider">Whitelisted funds</h2>

        {rows.length === 0 ? (
          <p className="text-sm text-muted">No hedge funds whitelisted yet. Add the first one above.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {rows.map((row) => (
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

                {confirmRemove === row.address ? (
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted">Remove?</span>
                    <button
                      onClick={() => handleRemove(row.address)}
                      disabled={isRemovePending}
                      className="text-error hover:text-text transition-colors focus:outline-none"
                    >
                      {isRemovePending && row.removing ? 'Removing...' : 'Yes'}
                    </button>
                    <button
                      onClick={() => setConfirmRemove(null)}
                      className="text-muted hover:text-text transition-colors focus:outline-none"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmRemove(row.address)}
                    className="text-sm text-muted hover:text-error transition-colors focus:outline-none"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {removeError && <p role="alert" className="text-sm text-error">{removeError.message}</p>}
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
