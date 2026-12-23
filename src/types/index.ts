/**
 * Core Type Definitions for kite-x402-rate-limiter
 * Compatible with KiteAI x402 Protocol Specifications (eip155:2368)
 */

export interface X402PaymentRequirement {
  scheme: "x402";
  network: "kite-testnet" | "kite-mainnet";
  chainId: number; // 2368 for Kite Testnet
  payee: string;
  amount: bigint;
  tokenAddress: string;
  nonce: string;
  expiry: number;
}

export interface X402Receipt {
  receiptId: string;
  payer: string;
  payee: string;
  amount: bigint;
  signature: string;
  timestamp: number;
  blockNumber?: number;
}

export interface AgentConfig {
  agentId: string;
  accountAddress: string;
  rpcEndpoint: string;
  settlementThreshold: bigint;
  timeoutMs: number;
}

export type ExecutionStatus = "PENDING" | "VERIFIED" | "FAILED";

export interface ExecutionRecord {
  id: string;
  status: ExecutionStatus;
  timestamp: number;
  payloadDigest: string;
  receipt?: X402Receipt;
}

// Compile-time assertions guarding the public type contracts against accidental drift.
type AssertExtends<T extends true> = T;
type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
  ? true
  : false;

type _PaymentAmountIsBigint = AssertExtends<Equals<X402PaymentRequirement["amount"], bigint>>;
type _PaymentSchemeIsLiteral = AssertExtends<Equals<X402PaymentRequirement["scheme"], "x402">>;
type _ReceiptBlockNumberOptional = AssertExtends<Equals<X402Receipt["blockNumber"], number | undefined>>;
type _ExecutionStatusUnion = AssertExtends<
  Equals<ExecutionStatus, "PENDING" | "VERIFIED" | "FAILED">
>;
type _ExecutionReceiptOptional = AssertExtends<
  Equals<ExecutionRecord["receipt"], X402Receipt | undefined>
>;
type _AgentSettlementThresholdIsBigint = AssertExtends<
  Equals<AgentConfig["settlementThreshold"], bigint>
>;
