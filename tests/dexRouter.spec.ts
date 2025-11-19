import { describe, it, expect } from 'vitest';
import { DexRouter, DexClient, DexQuote } from '../src/services/dexRouter';
import { OrderRequestPayload } from '../src/types/order';

const makeClient = (venue: DexQuote['venue'], price: number, liquidity = 500_000): DexClient => ({
  name: venue,
  async fetchQuote(order: OrderRequestPayload) {
    return {
      venue,
      price,
      liquidity,
      feeBps: 25,
      routeId: `${venue}-${order.side}`
    };
  }
});

const baseOrder: OrderRequestPayload = {
  baseSymbol: 'SOL',
  quoteSymbol: 'USDC',
  amount: 1,
  side: 'buy',
  slippageBps: 50
};

describe('DexRouter', () => {
  it('selects the lowest price for buy orders', async () => {
    const router = new DexRouter([makeClient('raydium', 24), makeClient('meteora', 22)]);
    const result = await router.route(baseOrder);
    expect(result.selected.venue).toBe('meteora');
  });

  it('selects the highest price for sell orders', async () => {
    const router = new DexRouter([makeClient('raydium', 24), makeClient('meteora', 22)]);
    const result = await router.route({ ...baseOrder, side: 'sell' });
    expect(result.selected.venue).toBe('raydium');
  });

  it('returns alternative quotes for transparency', async () => {
    const router = new DexRouter([
      makeClient('raydium', 24),
      makeClient('meteora', 22),
      makeClient('raydium', 21)
    ]);
    const result = await router.route(baseOrder);
    expect(result.alternatives.length).toBeGreaterThan(0);
  });

  it('prefers higher liquidity when prices tie', async () => {
    const router = new DexRouter([
      makeClient('raydium', 22, 600_000),
      makeClient('meteora', 22, 900_000)
    ]);
    const result = await router.route(baseOrder);
    expect(result.selected.venue).toBe('meteora');
  });

  it('flags SOL pairs that require WSOL wrapping', async () => {
    const router = new DexRouter([makeClient('raydium', 22)]);
    const result = await router.route({ ...baseOrder, baseSymbol: 'sol' });
    expect(result.requiresWsolWrap).toBe(true);
  });
});

