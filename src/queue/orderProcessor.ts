import { Worker, Job } from "bullmq";
import { randomBytes } from "crypto";
import { env } from "../config/env";
import { getRedisClient } from "../redis/redisClient";
import { orderEvents } from "../events/orderEvents";
import { OrderRepository } from "../repositories/orderRepository";
import { DexRouter } from "../services/dexRouter";
import { OrderStatus, StatusUpdate } from "../types/order";
import { sleep } from "../utils/sleep";

interface OrderJob {
  orderId: string;
}

export class OrderProcessor {
  private worker: Worker<OrderJob> | null = null;

  constructor(
    private readonly repository: OrderRepository,
    private readonly router: DexRouter
  ) {}

  start() {
    if (this.worker) return;

    this.worker = new Worker<OrderJob>(
      env.queueName,
      async (job) => this.handleJob(job),
      {
        connection: getRedisClient(),
        concurrency: env.maxConcurrentOrders,
      }
    );

    this.worker.on("failed", async (job, error) => {
      if (!job?.data.orderId) return;
      await this.repository.updateStatus(job.data.orderId, "failed", {
        failureReason: error?.message,
      });
      orderEvents.emitStatus({
        orderId: job.data.orderId,
        status: "failed",
        failureReason: error?.message,
        timestamp: new Date().toISOString(),
      });
    });
  }

  async shutdown() {
    await this.worker?.close();
  }

  private async handleJob(job: Job<OrderJob>) {
    const { orderId } = job.data;
    const record = await this.repository.findById(orderId);
    if (!record) {
      throw new Error(`Order ${orderId} not found`);
    }

    const routing = await this.router.route(record);
    await this.repository.updateStatus(orderId, "routing", {
      venue: routing.selected.venue,
    });
    await this.setStatus(orderId, "routing", {
      venue: routing.selected.venue,
    });
    await this.repository.appendLog(
      orderId,
      `Selected ${routing.selected.venue} @ ${routing.selected.price}`
    );

    if (routing.requiresWsolWrap) {
      await this.repository.appendLog(
        orderId,
        "Wrapping native SOL to WSOL for settlement"
      );
      await sleep(300);
    }

    await this.repository.updateStatus(orderId, "building");
    await this.setStatus(orderId, "building");
    await sleep(1200);

    const txHash = randomBytes(32).toString("hex");
    await this.repository.updateStatus(orderId, "submitted", {
      txHash,
      venue: routing.selected.venue,
    });
    await this.setStatus(orderId, "submitted", {
      txHash,
      venue: routing.selected.venue,
    });

    await sleep(1500);

    const executionPrice =
      routing.selected.price *
      (record.side === "buy"
        ? 1 + record.slippageBps / 10_000
        : 1 - record.slippageBps / 10_000);

    await this.repository.updateStatus(orderId, "confirmed", {
      executionPrice,
      txHash,
      venue: routing.selected.venue,
    });
    await this.setStatus(orderId, "confirmed", {
      executionPrice,
      txHash,
      venue: routing.selected.venue,
    });
  }

  private async setStatus(
    orderId: string,
    status: OrderStatus,
    extras?: Partial<StatusUpdate>
  ) {
    const payload: StatusUpdate = {
      orderId,
      status,
      timestamp: new Date().toISOString(),
      ...extras,
    };
    orderEvents.emitStatus(payload);
  }
}
