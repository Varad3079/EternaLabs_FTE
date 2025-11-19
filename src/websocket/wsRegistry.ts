import WebSocket from 'ws';
import { orderEvents } from '../events/orderEvents';
import { StatusUpdate } from '../types/order';

export class WebsocketRegistry {
  private connections = new Map<string, Set<WebSocket>>();

  constructor() {
    orderEvents.onStatus((update) => this.broadcast(update.orderId, update));
  }

  register(orderId: string, socket: WebSocket) {
    if (!this.connections.has(orderId)) {
      this.connections.set(orderId, new Set());
    }
    const bucket = this.connections.get(orderId)!;
    bucket.add(socket);

    socket.on('close', () => {
      bucket.delete(socket);
      if (bucket.size === 0) {
        this.connections.delete(orderId);
      }
    });
  }

  broadcast(orderId: string, payload: StatusUpdate) {
    const bucket = this.connections.get(orderId);
    if (!bucket) return;

    const serialized = JSON.stringify(payload);
    bucket.forEach((socket) => {
      if (socket.readyState === socket.OPEN) {
        socket.send(serialized);
      }
    });
  }
}

