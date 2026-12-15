import test from 'node:test';
import assert from 'node:assert/strict';

export interface Peer {
  user_id: string;
  name: string;
  color: string;
}

export interface ChatMessage {
  user_id: string;
  name: string;
  color: string;
  text: string;
}

export interface RemoteCursor {
  user_id: string;
  name: string;
  color: string;
  position: { x: number; y: number };
}

// Domain dispatcher testing WebSocketService logic
class TestableWsDispatcher {
  online = false;
  reconnectAllowed = true;
  appliedEchoIds = new Set<string>();
  peers: Peer[] = [];
  messages: ChatMessage[] = [];
  cursors: Record<string, RemoteCursor> = {};
  syncedState: any = null;
  executedCommands: any[] = [];

  handleClose(code: number): void {
    this.online = false;
    // Do not reconnect if rejected by server auth/permission codes
    if (code === 4001 || code === 4003) {
      this.reconnectAllowed = false;
    }
  }

  dispatch(msg: any): void {
    switch (msg.type) {
      case 'state:sync':
        this.syncedState = msg.state;
        break;

      case 'command:batch':
        for (const cmd of msg.commands || []) {
          if (!this.appliedEchoIds.has(cmd.command_id)) {
            this.executedCommands.push(cmd);
          }
        }
        break;

      case 'chat:message':
        this.messages.push({
          user_id: msg.user_id,
          name: msg.name || 'Anonymous',
          color: msg.color || '#cccccc',
          text: msg.text,
        });
        break;

      case 'peer:join':
        if (!this.peers.some(p => p.user_id === msg.peer.user_id)) {
          this.peers.push(msg.peer);
        }
        break;

      case 'peer:leave':
        this.peers = this.peers.filter(p => p.user_id !== msg.user_id);
        delete this.cursors[msg.user_id];
        break;

      case 'cursor:update':
        this.cursors[msg.user_id] = {
          user_id: msg.user_id,
          name: msg.name,
          color: msg.color,
          position: msg.position,
        };
        break;
    }
  }
}

test('WsDispatcher: handles state:sync and registers server snapshot', () => {
  const dispatcher = new TestableWsDispatcher();
  dispatcher.dispatch({
    type: 'state:sync',
    state: { entities: [{ id: 'e-1', name: 'Order' }], version: 4 },
  });

  assert.equal(dispatcher.syncedState.version, 4);
  assert.equal(dispatcher.syncedState.entities.length, 1);
});

test('WsDispatcher: ignores command:batch echo when command_id was already applied locally', () => {
  const dispatcher = new TestableWsDispatcher();
  dispatcher.appliedEchoIds.add('cmd-local-1');

  dispatcher.dispatch({
    type: 'command:batch',
    commands: [
      { command_id: 'cmd-local-1', command_type: 'MOVE_CLASS' },
      { command_id: 'cmd-remote-2', command_type: 'CREATE_CLASS' },
    ],
  });

  assert.equal(dispatcher.executedCommands.length, 1);
  assert.equal(dispatcher.executedCommands[0].command_id, 'cmd-remote-2');
});

test('WsDispatcher: peer:join adds peer and peer:leave removes peer and cursor', () => {
  const dispatcher = new TestableWsDispatcher();
  dispatcher.dispatch({
    type: 'peer:join',
    peer: { user_id: 'u-2', name: 'Alice', color: '#ff0000' },
  });
  dispatcher.dispatch({
    type: 'cursor:update',
    user_id: 'u-2',
    name: 'Alice',
    color: '#ff0000',
    position: { x: 50, y: 80 },
  });

  assert.equal(dispatcher.peers.length, 1);
  assert.deepStrictEqual(dispatcher.cursors['u-2'].position, { x: 50, y: 80 });

  dispatcher.dispatch({ type: 'peer:leave', user_id: 'u-2' });
  assert.equal(dispatcher.peers.length, 0);
  assert.equal(dispatcher.cursors['u-2'], undefined);
});

test('WsDispatcher: auth close codes (4001, 4003) abort automatic reconnection', () => {
  const dispatcher = new TestableWsDispatcher();
  dispatcher.online = true;

  // Normal drop (code 1006) keeps reconnection allowed
  dispatcher.handleClose(1006);
  assert.equal(dispatcher.online, false);
  assert.equal(dispatcher.reconnectAllowed, true);

  // Authentication error (code 4001: Missing token)
  dispatcher.handleClose(4001);
  assert.equal(dispatcher.reconnectAllowed, false);

  // Token expired / forbidden (code 4003)
  dispatcher.reconnectAllowed = true;
  dispatcher.handleClose(4003);
  assert.equal(dispatcher.reconnectAllowed, false);
});
