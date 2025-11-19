"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const wsRegistry_1 = require("../src/websocket/wsRegistry");
const orderEvents_1 = require("../src/events/orderEvents");
const events_1 = require("events");
class MockSocket extends events_1.EventEmitter {
    sent = [];
    readyState = 1;
    OPEN = 1;
    send(message) {
        this.sent.push(message);
    }
    close() {
        this.readyState = 3;
        this.emit('close');
    }
}
const makeStream = () => ({
    socket: new MockSocket()
});
(0, vitest_1.describe)('WebsocketRegistry', () => {
    (0, vitest_1.beforeEach)(() => {
        orderEvents_1.orderEvents.removeAllListeners('status');
    });
    (0, vitest_1.it)('stores subscriptions per order and rebroadcasts status events', () => {
        const registry = new wsRegistry_1.WebsocketRegistry();
        const stream = makeStream();
        registry.register('order-1', stream, {});
        orderEvents_1.orderEvents.emitStatus({
            orderId: 'order-1',
            status: 'routing',
            timestamp: new Date().toISOString()
        });
        (0, vitest_1.expect)(stream.socket.sent.length).toBe(1);
    });
    (0, vitest_1.it)('ignores broadcasts when there are no listeners', () => {
        const registry = new wsRegistry_1.WebsocketRegistry();
        (0, vitest_1.expect)(() => registry.broadcast('missing-order', {
            orderId: 'missing-order',
            status: 'pending',
            timestamp: new Date().toISOString()
        })).not.toThrow();
    });
    (0, vitest_1.it)('removes socket when connection closes', () => {
        const registry = new wsRegistry_1.WebsocketRegistry();
        const stream = makeStream();
        registry.register('order-1', stream, {});
        stream.socket.close();
        orderEvents_1.orderEvents.emitStatus({
            orderId: 'order-1',
            status: 'routing',
            timestamp: new Date().toISOString()
        });
        (0, vitest_1.expect)(stream.socket.sent.length).toBe(0);
    });
});
//# sourceMappingURL=websocketRegistry.spec.js.map