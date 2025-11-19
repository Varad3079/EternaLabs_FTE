import { randomUUID } from 'crypto';
import { OrderRecord, OrderRequestPayload, DexVenue } from '../types/order';

export interface DexQuote {
  venue: DexVenue;
  price: number;
  liquidity: number;
  feeBps: number;
  routeId: string;
}

export interface DexClient {
  name: DexVenue;
  fetchQuote(order: OrderRequestPayload): Promise<DexQuote>;
}

const basePriceMap: Record<string, number> = {
  SOLUSDC: 175,
  WSOLUSDC: 175,
  BONKUSDC: 0.000024,
  JUPUSDC: 1.12
};

const SOL_SYMBOL = 'SOL';
const WSOL_SYMBOL = 'WSOL';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class MockDexClient implements DexClient {
  constructor(public readonly name: DexVenue, private readonly latencyMs = 2200) {}

  async fetchQuote(order: OrderRequestPayload): Promise<DexQuote> {
    await delay(this.latencyMs + Math.random() * 500);
    const key = `${order.baseSymbol}${order.quoteSymbol}`.toUpperCase();
    const seedPrice = basePriceMap[key] ?? 1;
    const variance = 1 + (Math.random() * 0.05 - 0.025); // ±2.5%
    const price = seedPrice * variance;
    const liquidity = Math.random() * 1_000_000 + 250_000;
    const feeBps = this.name === 'raydium' ? 25 : 30;
    return {
      venue: this.name,
      price,
      liquidity,
      feeBps,
      routeId: randomUUID()
    };
  }
}

export interface RoutingDecision {
  orderId: string;
  selected: DexQuote;
  alternatives: DexQuote[];
  requiresWsolWrap: boolean;
}

type OrderLike = OrderRecord | OrderRequestPayload;

const normalizeOrderSymbols = <T extends OrderLike>(order: T) => {
  const base = order.baseSymbol.toUpperCase();
  const quote = order.quoteSymbol.toUpperCase();
  const needsWrap = base === SOL_SYMBOL || quote === SOL_SYMBOL;
  const normalized = {
    ...order,
    baseSymbol: base === SOL_SYMBOL ? WSOL_SYMBOL : base,
    quoteSymbol: quote === SOL_SYMBOL ? WSOL_SYMBOL : quote
  } as T;
  return { normalized, needsWrap };
};

export class DexRouter {
  constructor(private readonly clients: DexClient[]) {}

  async route(order: OrderLike): Promise<RoutingDecision> {
    const { normalized, needsWrap } = normalizeOrderSymbols(order);

    if (!this.clients.length) {
      throw new Error('No DEX clients configured for routing');
    }

    const quotes = await Promise.all(this.clients.map((client) => client.fetchQuote(normalized)));

    const sorted = quotes.sort((a, b) => {
      if ('side' in normalized && normalized.side === 'sell') {
        if (Math.abs(b.price - a.price) < 1e-9) {
          return b.liquidity - a.liquidity;
        }
        return b.price - a.price;
      }

      if (Math.abs(a.price - b.price) < 1e-9) {
        return b.liquidity - a.liquidity;
      }
      return a.price - b.price;
    });

    const [best, ...rest] = sorted;
    if (!best) {
      throw new Error('Failed to obtain quotes for order routing');
    }

    return {
      orderId: 'id' in order ? order.id : 'pending',
      selected: best,
      alternatives: rest,
      requiresWsolWrap: needsWrap
    };
  }
}

