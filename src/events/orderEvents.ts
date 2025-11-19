import EventEmitter from 'events';
import { StatusUpdate } from '../types/order';

type Events = {
  status: StatusUpdate;
};

class OrderEventBus extends EventEmitter {
  emitStatus(update: StatusUpdate) {
    this.emit('status', update);
  }

  onStatus(listener: (update: StatusUpdate) => void) {
    this.on('status', listener);
  }
}

export const orderEvents = new OrderEventBus();

