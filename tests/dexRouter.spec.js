"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const dexRouter_1 = require("../src/services/dexRouter");
const order_1 = require("../src/types/order");
const makeClient = (venue, price, liquidity = 500_000) => ({
    name: venue,
    async fetchQuote(order) {
        return {
            venue,
            price,
            liquidity,
            feeBps: 25,
            routeId: `${venue}-${order.side}`
        };
    }
});
const baseOrder = {
    baseSymbol: 'SOL',
    quoteSymbol: 'USDC',
    amount: 1,
    side: 'buy',
    slippageBps: 50
};
(0, vitest_1.describe)('DexRouter', () => {
    (0, vitest_1.it)('selects the lowest price for buy orders', async () => {
        const router = new dexRouter_1.DexRouter([makeClient('raydium', 24), makeClient('meteora', 22)]);
        const result = await router.route(baseOrder);
        (0, vitest_1.expect)(result.selected.venue).toBe('meteora');
    });
    (0, vitest_1.it)('selects the highest price for sell orders', async () => {
        const router = new dexRouter_1.DexRouter([makeClient('raydium', 24), makeClient('meteora', 22)]);
        const result = await router.route({ ...baseOrder, side: 'sell' });
        (0, vitest_1.expect)(result.selected.venue).toBe('raydium');
    });
    (0, vitest_1.it)('returns alternative quotes for transparency', async () => {
        const router = new dexRouter_1.DexRouter([
            makeClient('raydium', 24),
            makeClient('meteora', 22),
            makeClient('raydium', 21)
        ]);
        const result = await router.route(baseOrder);
        (0, vitest_1.expect)(result.alternatives.length).toBeGreaterThan(0);
    });
    (0, vitest_1.it)('prefers higher liquidity when prices tie', async () => {
        const router = new dexRouter_1.DexRouter([
            makeClient('raydium', 22, 600_000),
            makeClient('meteora', 22, 900_000)
        ]);
        const result = await router.route(baseOrder);
        (0, vitest_1.expect)(result.selected.venue).toBe('meteora');
    });
    (0, vitest_1.it)('flags SOL pairs that require WSOL wrapping', async () => {
        const router = new dexRouter_1.DexRouter([makeClient('raydium', 22)]);
        const result = await router.route({ ...baseOrder, baseSymbol: 'sol' });
        (0, vitest_1.expect)(result.requiresWsolWrap).toBe(true);
    });
});
//# sourceMappingURL=dexRouter.spec.js.map