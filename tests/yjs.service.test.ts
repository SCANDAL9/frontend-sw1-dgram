import test from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';

// Functions under test (from yjs.service.ts)
function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

test('uint8ArrayToBase64 and base64ToUint8Array roundtrip', () => {
  const original = new Uint8Array([0, 1, 2, 255, 128, 64, 32, 16]);
  const b64 = uint8ArrayToBase64(original);
  const decoded = base64ToUint8Array(b64);
  assert.deepStrictEqual(Array.from(decoded), Array.from(original));
});

test('Yjs documents converge across base64 encoded delta exchange', () => {
  const doc1 = new Y.Doc();
  const doc2 = new Y.Doc();

  // Peer 1 creates a map and sets key
  const map1 = doc1.getMap('entities');
  let update1B64 = '';
  doc1.on('update', (update: Uint8Array) => {
    update1B64 = uint8ArrayToBase64(update);
  });

  map1.set('ent_1', { name: 'Order', attributes: ['id', 'total'] });

  // Peer 2 applies update from peer 1
  assert.ok(update1B64.length > 0);
  const update1Bytes = base64ToUint8Array(update1B64);
  Y.applyUpdate(doc2, update1Bytes);

  const map2 = doc2.getMap('entities');
  assert.deepStrictEqual(map2.get('ent_1'), { name: 'Order', attributes: ['id', 'total'] });

  // Peer 2 modifies independently
  let update2B64 = '';
  doc2.on('update', (update: Uint8Array) => {
    update2B64 = uint8ArrayToBase64(update);
  });
  map2.set('ent_2', { name: 'Customer', attributes: ['id', 'email'] });

  // Peer 1 applies update from peer 2
  assert.ok(update2B64.length > 0);
  const update2Bytes = base64ToUint8Array(update2B64);
  Y.applyUpdate(doc1, update2Bytes);

  // Both documents must converge to identical state
  assert.deepStrictEqual(map1.toJSON(), map2.toJSON());
  assert.strictEqual(map1.size, 2);
  assert.strictEqual(map2.size, 2);
});

test('Yjs text concurrent insertion deterministically merges', () => {
  const doc1 = new Y.Doc();
  const doc2 = new Y.Doc();

  // Initial common state
  const text1 = doc1.getText('notes');
  text1.insert(0, 'Hello');
  const initialUpdate = Y.encodeStateAsUpdate(doc1);
  Y.applyUpdate(doc2, initialUpdate);

  // Peer 1 appends " World"
  text1.insert(5, ' World');
  const update1 = Y.encodeStateAsUpdate(doc1);

  // Peer 2 prepends "Start: "
  const text2 = doc2.getText('notes');
  text2.insert(0, 'Start: ');
  const update2 = Y.encodeStateAsUpdate(doc2);

  // Cross sync
  Y.applyUpdate(doc1, update2);
  Y.applyUpdate(doc2, update1);

  // Both should have identical content
  assert.strictEqual(text1.toString(), text2.toString());
});
