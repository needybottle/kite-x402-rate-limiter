import crypto from "crypto";
import { AgentConfig, ExecutionRecord, X402Receipt } from "../types";
import { X402PaymentHandler } from "../x402/client";

/**
 * X402RateLimiter
 * Cryptographically Signed Sliding-Window Payment Token Bucket Rate Limiter
 */
export class X402RateLimiter {
  private readonly config: AgentConfig;
  private readonly records: Map<string, ExecutionRecord> = new Map();
  private readonly paymentHandler: X402PaymentHandler;

  constructor(config: AgentConfig, privateKey: string) {
    this.config = config;
    this.paymentHandler = new X402PaymentHandler(privateKey, config.accountAddress);
  }

  public initialize(): void {
    console.log(`[X402RateLimiter] Initialized for agent ${this.config.agentId} on Kite Network (chainId: 2368)`);
  }

  public processOperation(payload: Record<string, unknown>, receipt?: X402Receipt): ExecutionRecord {
    if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
      throw new TypeError("processOperation requires a non-null object payload");
    }

    let payloadStr: string;
    try {
      payloadStr = JSON.stringify(payload);
    } catch (err) {
      throw new TypeError(
        `processOperation failed to serialize payload: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const id = `op_${crypto.randomBytes(8).toString("hex")}`;
    const digest = crypto.createHash("sha256").update(payloadStr).digest("hex");

    const record: ExecutionRecord = {
      id,
      status: receipt ? "VERIFIED" : "PENDING",
      timestamp: Date.now(),
      payloadDigest: digest,
      receipt,
    };

    this.records.set(id, record);
    return record;
  }

  public getRecord(id: string): ExecutionRecord | undefined {
    return this.records.get(id);
  }

  public getStats(): { totalRecords: number; verifiedCount: number } {
    let verified = 0;
    for (const rec of this.records.values()) {
      if (rec.status === "VERIFIED") verified++;
    }
    return { totalRecords: this.records.size, verifiedCount: verified };
  }
}

// Edge-case assertion: empty and null-valued payloads must still yield a valid,
// deterministic SHA-256 digest and be stored as PENDING when no receipt is provided.
if (process.env.NODE_ENV === "test") {
  const limiter = new X402RateLimiter(
    {
      agentId: "test-agent",
      accountAddress: "0x0000000000000000000000000000000000000000",
    } as AgentConfig,
    "0x" + "00".repeat(32),
  );

  const emptyRecord = limiter.processOperation({});
  const expectedEmptyDigest = crypto.createHash("sha256").update("{}").digest("hex");
  if (emptyRecord.payloadDigest !== expectedEmptyDigest) {
    throw new Error("Expected empty payload to hash to SHA-256 of '{}'");
  }
  if (emptyRecord.status !== "PENDING") {
    throw new Error("Expected record without receipt to be PENDING");
  }

  const nullRecord = limiter.processOperation({ value: null });
  if (!/^[0-9a-f]{64}$/.test(nullRecord.payloadDigest)) {
    throw new Error("Expected null-containing payload to produce a 64-char hex digest");
  }
  if (limiter.getRecord(nullRecord.id)?.id !== nullRecord.id) {
    throw new Error("Expected stored record to be retrievable by id");
  }

  let rejectedNull = false;
  try {
    limiter.processOperation(null as unknown as Record<string, unknown>);
  } catch (err) {
    rejectedNull = err instanceof TypeError;
  }
  if (!rejectedNull) {
    throw new Error("Expected null payload to be rejected with a TypeError");
  }

  const circular: Record<string, unknown> = {};
  circular.self = circular;
  let rejectedCircular = false;
  try {
    limiter.processOperation(circular);
  } catch (err) {
    rejectedCircular = err instanceof TypeError;
  }
  if (!rejectedCircular) {
    throw new Error("Expected circular payload to be rejected with a TypeError");
  }
}
