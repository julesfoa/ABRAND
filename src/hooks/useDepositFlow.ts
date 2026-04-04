'use client'

import { useEffect, useState } from 'react'
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi'
import { useAccount } from 'wagmi'
import { useContractAddresses, erc20Abi, fundVaultAbi, parseUSDC } from '@/lib/contracts'

export type DepositState =
  | 'IDLE'
  | 'APPROVING'
  | 'APPROVE_CONFIRMED'
  | 'DEPOSITING'
  | 'DONE'
  | 'APPROVE_FAILED'
  | 'DEPOSIT_FAILED'

export function useDepositFlow() {
  const { address } = useAccount()
  const { vaultAddress, usdcAddress } = useContractAddresses()
  const [state, setState] = useState<DepositState>('IDLE')
  const [error, setError] = useState<string | null>(null)
  const [amount, setAmount] = useState('')

  const {
    writeContract: writeApprove,
    data: approveTxHash,
    error: approveWriteError,
    reset: resetApprove,
  } = useWriteContract()

  const {
    writeContract: writeDeposit,
    data: depositTxHash,
    error: depositWriteError,
    reset: resetDeposit,
  } = useWriteContract()

  const { isSuccess: approveConfirmed, isError: approveReceiptError } =
    useWaitForTransactionReceipt({ hash: approveTxHash })

  const { isSuccess: depositConfirmed, isError: depositReceiptError } =
    useWaitForTransactionReceipt({ hash: depositTxHash })

  useEffect(() => {
    if (approveTxHash) setState('APPROVING')
  }, [approveTxHash])

  // approve confirmed → trigger ERC4626 deposit(assets, receiver)
  useEffect(() => {
    if (!approveConfirmed || !address) return
    setState('APPROVE_CONFIRMED')
    const parsed = parseUSDC(amount)
    writeDeposit({
      address: vaultAddress,
      abi: fundVaultAbi,
      functionName: 'deposit',
      args: [parsed, address],
    })
    setState('DEPOSITING')
  }, [approveConfirmed]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (depositConfirmed) setState('DONE')
  }, [depositConfirmed])

  useEffect(() => {
    if (approveWriteError || approveReceiptError) {
      setState('APPROVE_FAILED')
      setError(approveWriteError?.message ?? 'Approval failed')
    }
  }, [approveWriteError, approveReceiptError])

  useEffect(() => {
    if (depositWriteError || depositReceiptError) {
      setState('DEPOSIT_FAILED')
      setError(depositWriteError?.message ?? 'Deposit failed')
    }
  }, [depositWriteError, depositReceiptError])

  function startDeposit() {
    const parsed = parseUSDC(amount)
    if (parsed === 0n) return
    setError(null)
    resetApprove()
    resetDeposit()
    setState('APPROVING')
    writeApprove({
      address: usdcAddress,
      abi: erc20Abi,
      functionName: 'approve',
      args: [vaultAddress, parsed],
    })
  }

  function reset() {
    setState('IDLE')
    setError(null)
    setAmount('')
    resetApprove()
    resetDeposit()
  }

  const buttonLabel: Record<DepositState, string> = {
    IDLE: 'Approve USDC',
    APPROVING: 'Approving...',
    APPROVE_CONFIRMED: 'Approved',
    DEPOSITING: 'Depositing...',
    DONE: 'Done',
    APPROVE_FAILED: 'Retry Approval',
    DEPOSIT_FAILED: 'Retry Deposit',
  }

  const isPending = state === 'APPROVING' || state === 'DEPOSITING'
  const isDone = state === 'DONE'

  return {
    state,
    error,
    amount,
    setAmount,
    startDeposit,
    reset,
    buttonLabel: buttonLabel[state],
    isPending,
    isDone,
  }
}
