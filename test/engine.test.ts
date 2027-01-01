import assert from "assert";
import { X402RateLimiter } from "../src/core/engine";
import { X402PaymentHandler } from "../src/x402/client";
import { X402PaymentRequirement } from "../src/types";

/**
 * End-to-end smoke tests for the kite-x402-rate-limiter engine.
 *
 * The suite exercises three stages in order:
 * 1. Processing an unverified operation (no receipt) and asserting it is
 *    recorded as `PENDING` with a generated `op_`-prefixed identifier.
 * 2. Generating and verifying an x402 payment receipt for a sample payment
 *    requirement, asserting the payer matches the configured account address.
 * 3. Re-processing an operation with a valid receipt and asserting it is
 *    recorded as `VERIFIED`, then checking aggregate engine statistics.
 */
function createRequirement(
  overrides: Partial<X402PaymentRequirement> = {},
): X402PaymentRequirement {
  return {
    scheme: "x402",
    network: "kite-testnet",
    chainId: 2368,
    payee: "0x2222222222222222222222222222222222222222",
    amount: 500000n,
    tokenAddress: "0x0000000000000000000000000000000000000000",
    nonce: "nonce-9988",
    expiry: Date.now() + 60000,
    ...overrides,
  };
}

function runTests() {
  console.log("Running test suite for kite-x402-rate-limiter...");

  const config = {
    agentId: "test-agent-001",
    accountAddress: "0x1111111111111111111111111111111111111111",
    rpcEndpoint: "https://rpc-testnet.gokite.ai",
    settlementThreshold: 1000000n,
    timeoutMs: 5000,
  };

  const engine = new X402RateLimiter(config, "mock-private-key-12345");
  engine.initialize();

  // Test 1: Operation processing
  // An operation submitted without a receipt should be accepted but remain
  // PENDING until payment is verified, and should receive a generated op_ id.
  const op = engine.processOperation({ action: "test_inference", query: "kite-protocol" });
  assert.strictEqual(op.status, "PENDING");
  assert.ok(op.id.startsWith("op_"));

  // Test 2: x402 receipt generation & verification
  // Build a signed receipt for a sample payment requirement and confirm the
  // handler can verify it against that same requirement.
  const handler = new X402PaymentHandler("test-key", config.accountAddress);
  const requirement: X402PaymentRequirement = createRequirement();

  const receipt = handler.generateReceipt(requirement);
  assert.strictEqual(receipt.payer, config.accountAddress);
  assert.ok(handler.verifyReceipt(receipt, requirement));

  // Test 2b: Expired payment requirements must not verify
  // A receipt generated for a requirement whose expiry is already in the past
  // should be rejected by the handler.
  const expiredRequirement: X402PaymentRequirement = createRequirement({
    nonce: "nonce-expired-0001",
    expiry: Date.now() - 1000,
  });
  const expiredReceipt = handler.generateReceipt(expiredRequirement);
  assert.strictEqual(handler.verifyReceipt(expiredReceipt, expiredRequirement), false);

  // Test 2c: Mismatched payee must not verify
  // A receipt bound to one payee should be rejected when checked against a
  // requirement targeting a different payee, even if the nonce matches.
  const mismatchedPayeeRequirement: X402PaymentRequirement = createRequirement({
    payee: "0x3333333333333333333333333333333333333333",
  });
  assert.strictEqual(handler.verifyReceipt(receipt, mismatchedPayeeRequirement), false);

  // Test 3: Verified operation processing
  // Submitting an operation with a valid receipt should transition it to
  // VERIFIED, and the engine stats should reflect both recorded operations
  // with exactly one verified.
  const verifiedOp = engine.processOperation({ action: "paid_execution" }, receipt);
  assert.strictEqual(verifiedOp.status, "VERIFIED");

  const stats = engine.getStats();
  assert.strictEqual(stats.totalRecords, 2);
  assert.strictEqual(stats.verifiedCount, 1);

  console.log("✅ All kite-x402-rate-limiter test assertions passed successfully!");
}

runTests();
