import test from 'node:test';
import assert from 'node:assert/strict';

export interface Command {
  command_id: string;
  command_type: string;
  board_id: string;
  user_id: string;
  model_version: number;
  payload: Record<string, any>;
}

// In-memory isolated storage engine mimicking localStorage
class MockStorage {
  private store = new Map<string, string>();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }
}

class TestableOutboxService {
  private storage = new MockStorage();
  private readonly OUTBOX_KEY = 'dgram:outbox';
  private readonly MAX_OUTBOX_SIZE = 5; // Reduced for testing boundary conditions

  getAll(): Command[] {
    const raw = this.storage.getItem(this.OUTBOX_KEY);
    return raw ? (JSON.parse(raw) as Command[]) : [];
  }

  enqueue(cmd: Command): void {
    const queue = this.getAll();
    if (queue.some(c => c.command_id === cmd.command_id)) return;
    queue.push(cmd);
    if (queue.length > this.MAX_OUTBOX_SIZE) {
      queue.splice(0, queue.length - this.MAX_OUTBOX_SIZE);
    }
    this.storage.setItem(this.OUTBOX_KEY, JSON.stringify(queue));
  }

  dequeue(commandId: string): void {
    const queue = this.getAll().filter(c => c.command_id !== commandId);
    this.storage.setItem(this.OUTBOX_KEY, JSON.stringify(queue));
  }

  hasPending(): boolean {
    return this.getAll().length > 0;
  }

  flush(send: (cmd: Command) => void): void {
    for (const cmd of this.getAll()) {
      send(cmd);
    }
  }

  clear(): void {
    this.storage.removeItem(this.OUTBOX_KEY);
  }
}

test('OutboxService: enqueues commands and maintains insertion order', () => {
  const outbox = new TestableOutboxService();
  const cmd1: Command = {
    command_id: 'c-1',
    command_type: 'CREATE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 1,
    payload: { class_name: 'A' },
  };
  const cmd2: Command = {
    command_id: 'c-2',
    command_type: 'CREATE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 2,
    payload: { class_name: 'B' },
  };

  outbox.enqueue(cmd1);
  outbox.enqueue(cmd2);

  const list = outbox.getAll();
  assert.equal(list.length, 2);
  assert.equal(list[0].command_id, 'c-1');
  assert.equal(list[1].command_id, 'c-2');
  assert.equal(outbox.hasPending(), true);
});

test('OutboxService: enqueue is idempotent for identical command_id', () => {
  const outbox = new TestableOutboxService();
  const cmd: Command = {
    command_id: 'c-dup',
    command_type: 'MOVE_CLASS',
    board_id: 'b-1',
    user_id: 'u-1',
    model_version: 1,
    payload: { x: 10, y: 20 },
  };

  outbox.enqueue(cmd);
  outbox.enqueue(cmd);

  assert.equal(outbox.getAll().length, 1);
});

test('OutboxService: dequeue removes acknowledged command', () => {
  const outbox = new TestableOutboxService();
  outbox.enqueue({ command_id: 'c-1', command_type: 'A', board_id: 'b', user_id: 'u', model_version: 1, payload: {} });
  outbox.enqueue({ command_id: 'c-2', command_type: 'B', board_id: 'b', user_id: 'u', model_version: 2, payload: {} });

  outbox.dequeue('c-1');
  const remaining = outbox.getAll();
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].command_id, 'c-2');
});

test('OutboxService: caps queue at max size discarding oldest', () => {
  const outbox = new TestableOutboxService(); // max 5
  for (let i = 1; i <= 7; i++) {
    outbox.enqueue({
      command_id: `c-${i}`,
      command_type: 'CMD',
      board_id: 'b',
      user_id: 'u',
      model_version: i,
      payload: {},
    });
  }

  const items = outbox.getAll();
  assert.equal(items.length, 5);
  // Oldest c-1 and c-2 discarded; starts at c-3
  assert.equal(items[0].command_id, 'c-3');
  assert.equal(items[4].command_id, 'c-7');
});

test('OutboxService: flush sends commands in strict causal order', () => {
  const outbox = new TestableOutboxService();
  outbox.enqueue({ command_id: 'c-1', command_type: 'A', board_id: 'b', user_id: 'u', model_version: 1, payload: {} });
  outbox.enqueue({ command_id: 'c-2', command_type: 'B', board_id: 'b', user_id: 'u', model_version: 2, payload: {} });

  const dispatched: string[] = [];
  outbox.flush(cmd => dispatched.push(cmd.command_id));

  assert.deepStrictEqual(dispatched, ['c-1', 'c-2']);
});
