import { EventEmitter } from 'node:events';
import type { Logger } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ConnectionStateLogger } from './connection-state-logger';

function logger() {
  return { warn: vi.fn(), log: vi.fn() };
}

describe('ConnectionStateLogger', () => {
  it('avisa uma vez por queda e uma vez por volta, inclusive na segunda queda', async () => {
    const log = logger();
    const state = new ConnectionStateLogger(log as unknown as Logger, 'Worker');
    const client = new EventEmitter();
    state.watch(Promise.resolve(client));
    await Promise.resolve();
    const refused = Object.assign(new Error('refused'), { code: 'ECONNREFUSED' });

    state.down(refused);
    state.down(refused);
    client.emit('ready');
    client.emit('ready');
    state.down(refused);

    expect(log.warn).toHaveBeenCalledTimes(2);
    expect(log.warn).toHaveBeenCalledWith('Worker unavailable: ECONNREFUSED');
    expect(log.log).toHaveBeenCalledOnce();
    expect(log.log).toHaveBeenCalledWith('Worker connection restored');
  });

  it('não anuncia volta sem ter caído', async () => {
    const log = logger();
    const state = new ConnectionStateLogger(log as unknown as Logger, 'Fila');
    const client = new EventEmitter();
    state.watch(Promise.resolve(client));
    await Promise.resolve();

    client.emit('ready');

    expect(log.log).not.toHaveBeenCalled();
  });
});
