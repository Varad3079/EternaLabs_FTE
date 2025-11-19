import { FastifyInstance } from 'fastify';
import WebSocket from 'ws';
import { OrderService } from '../services/orderService';
import { OrderRequestSchema } from '../types/order';
import { WebsocketRegistry } from '../websocket/wsRegistry';

interface WsRequestQuery {
  orderId?: string;
}

export const registerOrderRoutes = (
  app: FastifyInstance,
  dependencies: {
    orderService: OrderService;
    wsRegistry: WebsocketRegistry;
  }
) => {
  const { orderService, wsRegistry } = dependencies;

  app.post('/api/orders/execute', async (request, reply) => {
    const parsed = OrderRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      reply.code(400);
      return { error: 'Invalid order payload', details: parsed.error.flatten() };
    }

    const order = await orderService.submitOrder(parsed.data);
    return { orderId: order.orderId };
  });

  app.get(
    '/api/orders/execute',
    { websocket: true },
    (socket: WebSocket, request) => {
      const { orderId } = request.query as WsRequestQuery;
      if (!orderId) {
        socket.send(JSON.stringify({ error: 'orderId is required' }));
        socket.close(1008, 'orderId missing');
        return;
      }

      wsRegistry.register(orderId, socket);
      socket.send(
        JSON.stringify({
          orderId,
          status: 'pending',
          timestamp: new Date().toISOString(),
          message: 'Subscribed to order updates'
        })
      );
    }
  );
};

