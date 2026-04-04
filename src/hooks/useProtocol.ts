'use client'

import { useReadContracts } from 'wagmi'
import { useAccount } from 'wagmi'
import {
  POOL_ADDRESS,
  USDC_ADDRESS,
  ABUSDC_ADDRESS,
  ADMIN_ADDRESS,
  poolAbi,
  erc20Abi,
} from '@/lib/contracts'

export function useProtocol() {
  const { address } = useAccount()

  const { data, isLoading, refetch } = useReadContracts({
    contracts: [
      { address: POOL_ADDRESS, abi: poolAbi, functionName: 'totalLiquidity' },
      { address: POOL_ADDRESS, abi: poolAbi, functionName: 'isHedgeFund', args: [address!] },
      { address: USDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [address!] },
      { address: ABUSDC_ADDRESS, abi: erc20Abi, functionName: 'balanceOf', args: [address!] },
    ],
    query: {
      enabled: !!address && !!POOL_ADDRESS,
      refetchInterval: 15_000,
    },
  })

  const totalLiquidity = data?.[0]?.result ?? 0n
  const isHedgeFund = data?.[1]?.result ?? false
  const usdcBalance = data?.[2]?.result ?? 0n
  const abusdcBalance = data?.[3]?.result ?? 0n

  const isAdmin =
    !!address &&
    !!ADMIN_ADDRESS &&
    address.toLowerCase() === ADMIN_ADDRESS.toLowerCase()

  return {
    address,
    totalLiquidity,
    isHedgeFund,
    usdcBalance,
    abusdcBalance,
    isAdmin,
    isLoading: isLoading && !!address,
    refetch,
  }
}
