import { describe, it, expect, beforeEach } from 'vitest';
import { WebsocketRegistry } from '../src/websocket/wsRegistry';
import { orderEvents } from '../src/events/orderEvents';
import { EventEmitter } from 'events';
import type { SocketStream } from '@fastify/websocket';

class MockSocket extends EventEmitter {
  public sent: string[] = [];
  public readyState = 1;
  public OPEN = 1;

  send(message: string) {
    this.sent.push(message);
  }

  close() {
    this.readyState = 3;
    this.emit('close');
  }
}

const makeStream = (): SocketStream => ({
  socket: new MockSocket() as never
});

describe('WebsocketRegistry', () => {
  beforeEach(() => {
    orderEvents.removeAllListeners('status');
  });

  it('stores subscriptions per order and rebroadcasts status events', () => {
    const registry = new WebsocketRegistry();
    const stream = makeStream();
    registry.register('order-1', stream, {} as never);

    orderEvents.emitStatus({
      orderId: 'order-1',
      status: 'routing',
      timestamp: new Date().toISOString()
    });

    expect((stream.socket as MockSocket).sent.length).toBe(1);
  });

  it('ignores broadcasts when there are no listeners', () => {
    const registry = new WebsocketRegistry();
    expect(() =>
      registry.broadcast('missing-order', {
        orderId: 'missing-order',
        status: 'pending',
        timestamp: new Date().toISOString()
      })
    ).not.toThrow();
  });

  it('removes socket when connection closes', () => {
    const registry = new WebsocketRegistry();
    const stream = makeStream();
    registry.register('order-1', stream, {} as never);
    (stream.socket as MockSocket).close();

    orderEvents.emitStatus({
      orderId: 'order-1',
      status: 'routing',
      timestamp: new Date().toISOString()
    });

    expect((stream.socket as MockSocket).sent.length).toBe(0);
  });
});

