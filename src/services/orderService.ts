import { Queue } from 'bullmq';
import { env } from '../config/env';
import { getRedisClient } from '../redis/redisClient';
import { orderEvents } from '../events/orderEvents';
import { OrderRepository } from '../repositories/orderRepository';
import { OrderRequestPayload, StatusUpdate } from '../types/order';
import { OrderRateLimiter } from './rateLimiter';

export interface OrderQueuePayload {
  orderId: string;
}

export class OrderService {
  private readonly queue: Queue<OrderQueuePayload>;
  private readonly rateLimiter: OrderRateLimiter;

  constructor(
    private readonly repository: OrderRepository,
    queue?: Queue<OrderQueuePayload>,
    rateLimiter?: OrderRateLimiter
  ) {
    this.queue =
      queue ??
      new Queue<OrderQueuePayload>(env.queueName, {
        connection: getRedisClient(),
        defaultJobOptions: {
          attempts: 3,
          backoff: { type: 'exponential', delay: 1000 },
          removeOnComplete: true,
          removeOnFail: false
        }
      });
    this.rateLimiter = rateLimiter ?? new OrderRateLimiter('orders-per-minute');
  }

  async submitOrder(payload: OrderRequestPayload) {
    const allowed = await this.rateLimiter.consume(env.maxOrdersPerMinute);
    if (!allowed) {
      throw new Error('Order rate limit exceeded, please retry shortly.');
    }

    const order = await this.repository.create(payload, 'market');
    await this.queue.add('execute-market', { orderId: order.id });

    const statusPayload: StatusUpdate = {
      orderId: order.id,
      status: 'pending',
      timestamp: new Date().toISOString()
    };
    orderEvents.emitStatus(statusPayload);

    return { orderId: order.id };
  }

  getQueue() {
    return this.queue;
  }
}

