import Fastify from 'fastify';
import websocket from '@fastify/websocket';
import { env } from './config/env';
import { getPgPool } from './db/postgres';
import {
  InMemoryOrderRepository,
  OrderRepository,
  PgOrderRepository
} from './repositories/orderRepository';
import { OrderService } from './services/orderService';
import { registerOrderRoutes } from './routes/orders';
import { WebsocketRegistry } from './websocket/wsRegistry';
import { DexRouter, MockDexClient } from './services/dexRouter';
import { OrderProcessor } from './queue/orderProcessor';

export const buildServer = async () => {
  const app = Fastify({
    logger: true
  });

  await app.register(websocket);

  const pool = getPgPool();
  let repository: OrderRepository;
  if (pool) {
    const pgRepo = new PgOrderRepository(pool);
    await pgRepo.init();
    repository = pgRepo;
  } else {
    app.log.warn('DATABASE_URL missing; falling back to in-memory store');
    repository = new InMemoryOrderRepository();
  }

  const dexRouter = new DexRouter([
    new MockDexClient('raydium', 2200),
    new MockDexClient('meteora', 2500)
  ]);
  const orderService = new OrderService(repository);
  const wsRegistry = new WebsocketRegistry();
  const processor = new OrderProcessor(repository, dexRouter);
  processor.start();

  registerOrderRoutes(app, { orderService, wsRegistry });

  app.addHook('onClose', async () => {
    await processor.shutdown();
    await pool?.end();
  });

  return app;
};

export const start = async () => {
  const app = await buildServer();
  try {
    await app.listen({ port: env.port, host: '0.0.0.0' });
    app.log.info(`Server listening on port ${env.port}`);
  } catch (error) {
    app.log.error(error);
    process.exit(1);
  }
};

