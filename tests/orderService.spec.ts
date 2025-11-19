import { describe, it, expect, vi, beforeEach } from 'vitest';
import { OrderService } from '../src/services/orderService';
import { InMemoryOrderRepository } from '../src/repositories/orderRepository';
import { orderEvents } from '../src/events/orderEvents';
import { OrderRequestPayload } from '../src/types/order';
import type { Queue } from 'bullmq';
import { OrderQueuePayload } from '../src/services/orderService';
import { OrderRateLimiter } from '../src/services/rateLimiter';

class FakeQueue implements Pick<Queue<OrderQueuePayload>, 'add'> {
  public jobs: { name: string; data: OrderQueuePayload }[] = [];

  async add(name: string, data: OrderQueuePayload) {
    this.jobs.push({ name, data });
    return { id: data.orderId } as never;
  }
}

class FakeLimiter implements Pick<OrderRateLimiter, 'consume'> {
  constructor(private result = true) {}

  async consume(_limit: number) {
    return this.result;
  }
}

const payload: OrderRequestPayload = {
  customerId: 'user-1',
  baseSymbol: 'SOL',
  quoteSymbol: 'USDC',
  amount: 2,
  side: 'buy',
  slippageBps: 40
};

describe('OrderService', () => {
  let queue: FakeQueue;
  let repository: InMemoryOrderRepository;

  beforeEach(() => {
    queue = new FakeQueue();
    repository = new InMemoryOrderRepository();
    vi.spyOn(orderEvents, 'emitStatus');
  });

  it('persists order record and enqueues execution job', async () => {
    const service = new OrderService(
      repository,
      queue as unknown as Queue<OrderQueuePayload>,
      new FakeLimiter()
    );
    const { orderId } = await service.submitOrder(payload);
    expect(orderId).toBeDefined();
    expect(queue.jobs[0]?.data.orderId).toBe(orderId);
  });

  it('emits pending status immediately after submission', async () => {
    const service = new OrderService(
      repository,
      queue as unknown as Queue<OrderQueuePayload>,
      new FakeLimiter()
    );
    const { orderId } = await service.submitOrder(payload);
    expect(orderEvents.emitStatus).toHaveBeenCalledWith(
      expect.objectContaining({ orderId, status: 'pending' })
    );
  });

  it('stores order with default market type', async () => {
    const service = new OrderService(
      repository,
      queue as unknown as Queue<OrderQueuePayload>,
      new FakeLimiter()
    );
    const { orderId } = await service.submitOrder(payload);
    const record = await repository.findById(orderId);
    expect(record?.orderType).toBe('market');
  });

  it('handles repository errors gracefully', async () => {
    const badRepo = {
      create: vi.fn().mockRejectedValue(new Error('db down'))
    } as unknown as InMemoryOrderRepository;
    const service = new OrderService(
      badRepo,
      queue as unknown as Queue<OrderQueuePayload>,
      new FakeLimiter()
    );
    await expect(service.submitOrder(payload)).rejects.toThrow('db down');
  });

  it('enforces rate limits when limit exceeded', async () => {
    const service = new OrderService(
      repository,
      queue as unknown as Queue<OrderQueuePayload>,
      new FakeLimiter(false)
    );
    await expect(service.submitOrder(payload)).rejects.toThrow('Order rate limit exceeded');
  });
});

