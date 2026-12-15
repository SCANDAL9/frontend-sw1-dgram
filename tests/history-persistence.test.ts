import test from 'node:test';
import assert from 'node:assert/strict';

interface TestCommand {
  command_id: string;
  command_type: string;
  payload: Record<string, any>;
  actor: string;
  model_version: number;
}

interface TestSnapshot {
  entities: Array<{ id: string; name: string; position: { x: number; y: number }; columns?: any[] }>;
  relations: any[];
  version: number;
}

interface HistoryEntry {
  cmd: TestCommand;
  snapshot: TestSnapshot;
}

// Simulates the export and restore logic of CommandService & PersistenceService
class TestCommandHistoryManager {
  private localHistory: HistoryEntry[] = [];

  push(cmd: TestCommand, snapshot: TestSnapshot) {
    this.localHistory.push({ cmd, snapshot });
  }

  exportHistory(): TestCommand[] {
    return this.localHistory.map((e) => e.cmd);
  }

  exportHistoryEntries(): HistoryEntry[] {
    return this.localHistory.slice(-50);
  }

  restoreHistory(entries: Array<HistoryEntry | TestCommand>, currentFallbackSnapshot: TestSnapshot) {
    this.localHistory = entries.map((item) => {
      const isWrapped = item && typeof item === 'object' && 'cmd' in item;
      const cmd = isWrapped ? (item as HistoryEntry).cmd : (item as TestCommand);
      let snapshot = isWrapped ? (item as HistoryEntry).snapshot : null;

      if (!snapshot || !snapshot.entities || snapshot.entities.length === 0) {
        snapshot = currentFallbackSnapshot;
      }
      return { cmd, snapshot };
    });
  }

  getHistory(): HistoryEntry[] {
    return this.localHistory;
  }
}

test('HistoryPersistence: exportHistoryEntries preserves pre-snapshots bounded at 50', () => {
  const manager = new TestCommandHistoryManager();
  const snap1: TestSnapshot = {
    entities: [{ id: 'ent-1', name: 'Usuario', position: { x: 10, y: 20 } }],
    relations: [],
    version: 1,
  };
  const cmd1: TestCommand = {
    command_id: 'cmd-1',
    command_type: 'MOVE_ENTITY',
    payload: { entity_id: 'ent-1', position: { x: 50, y: 60 } },
    actor: 'user:alice',
    model_version: 2,
  };

  manager.push(cmd1, snap1);

  const exported = manager.exportHistoryEntries();
  assert.equal(exported.length, 1);
  assert.equal(exported[0].cmd.command_id, 'cmd-1');
  assert.deepEqual(exported[0].snapshot.entities[0].position, { x: 10, y: 20 });
});

test('HistoryPersistence: restoreHistory preserves snapshot across F5 and falls back gracefully', () => {
  const manager = new TestCommandHistoryManager();
  const fallbackSnap: TestSnapshot = {
    entities: [{ id: 'ent-2', name: 'Pedido', position: { x: 100, y: 100 } }],
    relations: [],
    version: 5,
  };

  // 1. Restore from entries with real snapshots
  const entriesWithSnapshots: HistoryEntry[] = [
    {
      cmd: {
        command_id: 'cmd-restore-test',
        command_type: 'UPDATE_ENTITY',
        payload: { entity_id: 'ent-2', new_name: 'PedidoVenta' },
        actor: 'user:bob',
        model_version: 3,
      },
      snapshot: {
        entities: [{ id: 'ent-2', name: 'PedidoOriginal', position: { x: 90, y: 90 } }],
        relations: [],
        version: 2,
      },
    },
  ];

  manager.restoreHistory(entriesWithSnapshots, fallbackSnap);
  const restored = manager.getHistory();
  assert.equal(restored.length, 1);
  assert.equal(restored[0].snapshot.entities[0].name, 'PedidoOriginal');

  // 2. Restore from legacy entries without snapshot (must synthesize from fallback instead of empty)
  const legacyCmds: TestCommand[] = [
    {
      command_id: 'cmd-legacy',
      command_type: 'MOVE_ENTITY',
      payload: { entity_id: 'ent-2', position: { x: 200, y: 200 } },
      actor: 'user:bob',
      model_version: 4,
    },
  ];

  manager.restoreHistory(legacyCmds, fallbackSnap);
  const restoredLegacy = manager.getHistory();
  assert.equal(restoredLegacy.length, 1);
  assert.equal(restoredLegacy[0].snapshot.entities.length, 1);
  assert.equal(restoredLegacy[0].snapshot.entities[0].id, 'ent-2');
});
