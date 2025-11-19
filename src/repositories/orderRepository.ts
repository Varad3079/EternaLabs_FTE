import { Pool } from 'pg';
import { randomUUID } from 'crypto';
import {
  OrderRecord,
  OrderRequestPayload,
  OrderStatus,
  SupportedOrderType
} from '../types/order';

export interface OrderRepository {
  create(order: OrderRequestPayload, orderType: SupportedOrderType): Promise<OrderRecord>;
  updateStatus(
    orderId: string,
    status: OrderStatus,
    extras?: Partial<Pick<OrderRecord, 'txHash' | 'executionPrice' | 'venue' | 'failureReason'>>
  ): Promise<OrderRecord | null>;
  findById(orderId: string): Promise<OrderRecord | null>;
  appendLog(orderId: string, message: string): Promise<void>;
}

export class InMemoryOrderRepository implements OrderRepository {
  private store = new Map<string, OrderRecord>();
  private logs = new Map<string, string[]>();

  async create(order: OrderRequestPayload, orderType: SupportedOrderType): Promise<OrderRecord> {
    const now = new Date();
    const record: OrderRecord = {
      id: randomUUID(),
      orderType,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
      ...order
    };
    this.store.set(record.id, record);
    this.logs.set(record.id, []);
    return record;
  }

  async updateStatus(
    orderId: string,
    status: OrderStatus,
    extras?: Partial<Pick<OrderRecord, 'txHash' | 'executionPrice' | 'venue' | 'failureReason'>>
  ): Promise<OrderRecord | null> {
    const existing = this.store.get(orderId);
    if (!existing) return null;
    const next: OrderRecord = {
      ...existing,
      status,
      updatedAt: new Date(),
      ...extras
    };
    this.store.set(orderId, next);
    return next;
  }

  async findById(orderId: string): Promise<OrderRecord | null> {
    return this.store.get(orderId) ?? null;
  }

  async appendLog(orderId: string, message: string): Promise<void> {
    const logs = this.logs.get(orderId);
    if (!logs) return;
    logs.push(`${new Date().toISOString()} ${message}`);
  }
}

export class PgOrderRepository implements OrderRepository {
  constructor(private readonly pool: Pool) {}

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id UUID PRIMARY KEY,
        customer_id TEXT,
        order_type TEXT NOT NULL,
        base_symbol TEXT NOT NULL,
        quote_symbol TEXT NOT NULL,
        amount NUMERIC NOT NULL,
        side TEXT NOT NULL,
        slippage_bps INTEGER NOT NULL,
        status TEXT NOT NULL,
        venue TEXT,
        execution_price NUMERIC,
        tx_hash TEXT,
        failure_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS order_logs (
        id UUID PRIMARY KEY,
        order_id UUID REFERENCES orders(id),
        message TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  async create(order: OrderRequestPayload, orderType: SupportedOrderType): Promise<OrderRecord> {
    const id = randomUUID();
    const result = await this.pool.query(
      `
        INSERT INTO orders (
          id, customer_id, order_type, base_symbol, quote_symbol, amount, side, slippage_bps, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        RETURNING *
      `,
      [
        id,
        order.customerId ?? null,
        orderType,
        order.baseSymbol,
        order.quoteSymbol,
        order.amount,
        order.side,
        order.slippageBps,
        'pending'
      ]
    );
    return mapRow(result.rows[0]);
  }

  async updateStatus(
    orderId: string,
    status: OrderStatus,
    extras?: Partial<Pick<OrderRecord, 'txHash' | 'executionPrice' | 'venue' | 'failureReason'>>
  ): Promise<OrderRecord | null> {
    const keys = Object.keys(extras ?? {});
    const sets = ['status = $2', ...keys.map((key, idx) => `${toColumn(key)} = $${idx + 3}`), 'updated_at = NOW()'];
    const values = [orderId, status, ...(keys.map((key) => (extras as Record<string, unknown>)[key]))];
    const result = await this.pool.query(
      `UPDATE orders SET ${sets.join(', ')} WHERE id = $1 RETURNING *`,
      values
    );
    if (!result.rowCount) return null;
    return mapRow(result.rows[0]);
  }

  async findById(orderId: string): Promise<OrderRecord | null> {
    const result = await this.pool.query(`SELECT * FROM orders WHERE id = $1`, [orderId]);
    if (!result.rowCount) return null;
    return mapRow(result.rows[0]);
  }

  async appendLog(orderId: string, message: string): Promise<void> {
    await this.pool.query(
      `INSERT INTO order_logs (id, order_id, message) VALUES ($1, $2, $3)`,
      [randomUUID(), orderId, message]
    );
  }
}

const toColumn = (key: string) => {
  switch (key) {
    case 'txHash':
      return 'tx_hash';
    case 'executionPrice':
      return 'execution_price';
    case 'venue':
      return 'venue';
    case 'failureReason':
      return 'failure_reason';
    default:
      return key;
  }
};

const mapRow = (row: Record<string, unknown>): OrderRecord => ({
  id: row.id as string,
  customerId: (row.customer_id as string) ?? undefined,
  orderType: row.order_type as SupportedOrderType,
  baseSymbol: row.base_symbol as string,
  quoteSymbol: row.quote_symbol as string,
  amount: Number(row.amount),
  side: row.side as 'buy' | 'sell',
  slippageBps: Number(row.slippage_bps),
  status: row.status as OrderStatus,
  venue: row.venue ? (row.venue as OrderRecord['venue']) : undefined,
  executionPrice: row.execution_price ? Number(row.execution_price) : undefined,
  txHash: row.tx_hash as string | undefined,
  failureReason: row.failure_reason as string | undefined,
  createdAt: new Date(row.created_at as string),
  updatedAt: new Date(row.updated_at as string)
});

