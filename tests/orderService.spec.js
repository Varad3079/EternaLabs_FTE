"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const orderService_1 = require("../src/services/orderService");
const orderRepository_1 = require("../src/repositories/orderRepository");
const orderEvents_1 = require("../src/events/orderEvents");
const order_1 = require("../src/types/order");
const orderService_2 = require("../src/services/orderService");
const rateLimiter_1 = require("../src/services/rateLimiter");
class FakeQueue {
    jobs = [];
    async add(name, data) {
        this.jobs.push({ name, data });
        return { id: data.orderId };
    }
}
class FakeLimiter {
    result;
    constructor(result = true) {
        this.result = result;
    }
    async consume(_limit) {
        return this.result;
    }
}
const payload = {
    customerId: 'user-1',
    baseSymbol: 'SOL',
    quoteSymbol: 'USDC',
    amount: 2,
    side: 'buy',
    slippageBps: 40
};
(0, vitest_1.describe)('OrderService', () => {
    let queue;
    let repository;
    (0, vitest_1.beforeEach)(() => {
        queue = new FakeQueue();
        repository = new orderRepository_1.InMemoryOrderRepository();
        vitest_1.vi.spyOn(orderEvents_1.orderEvents, 'emitStatus');
    });
    (0, vitest_1.it)('persists order record and enqueues execution job', async () => {
        const service = new orderService_1.OrderService(repository, queue, new FakeLimiter());
        const { orderId } = await service.submitOrder(payload);
        (0, vitest_1.expect)(orderId).toBeDefined();
        (0, vitest_1.expect)(queue.jobs[0]?.data.orderId).toBe(orderId);
    });
    (0, vitest_1.it)('emits pending status immediately after submission', async () => {
        const service = new orderService_1.OrderService(repository, queue, new FakeLimiter());
        const { orderId } = await service.submitOrder(payload);
        (0, vitest_1.expect)(orderEvents_1.orderEvents.emitStatus).toHaveBeenCalledWith(vitest_1.expect.objectContaining({ orderId, status: 'pending' }));
    });
    (0, vitest_1.it)('stores order with default market type', async () => {
        const service = new orderService_1.OrderService(repository, queue, new FakeLimiter());
        const { orderId } = await service.submitOrder(payload);
        const record = await repository.findById(orderId);
        (0, vitest_1.expect)(record?.orderType).toBe('market');
    });
    (0, vitest_1.it)('handles repository errors gracefully', async () => {
        const badRepo = {
            create: vitest_1.vi.fn().mockRejectedValue(new Error('db down'))
        };
        const service = new orderService_1.OrderService(badRepo, queue, new FakeLimiter());
        await (0, vitest_1.expect)(service.submitOrder(payload)).rejects.toThrow('db down');
    });
    (0, vitest_1.it)('enforces rate limits when limit exceeded', async () => {
        const service = new orderService_1.OrderService(repository, queue, new FakeLimiter(false));
        await (0, vitest_1.expect)(service.submitOrder(payload)).rejects.toThrow('Order rate limit exceeded');
    });
});
//# sourceMappingURL=orderService.spec.js.map