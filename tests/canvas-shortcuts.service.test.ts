import test from 'node:test';
import assert from 'node:assert/strict';
import { CanvasKeyboardController } from '../src/app/modeling/diagram/services/canvas-keyboard.controller.ts';

test('CanvasKeyboardController: ignores events when typing in inputs', () => {
  const controller = new CanvasKeyboardController();
  const mockInput = { tagName: 'INPUT' };

  let undoCalled = false;
  const handled = controller.handleKeyDown(
    {
      target: mockInput,
      ctrlKey: true,
      key: 'z',
      shiftKey: false,
      preventDefault() {},
    } as any,
    { onUndo: () => { undoCalled = true; } }
  );

  assert.equal(handled, false);
  assert.equal(undoCalled, false);
});

test('CanvasKeyboardController: handles Ctrl+Z and Ctrl+Y shortcuts', () => {
  const controller = new CanvasKeyboardController();
  let undoCalled = false;
  let redoCalled = false;

  let prevented = false;
  const evUndo = {
    target: {},
    ctrlKey: true,
    key: 'z',
    shiftKey: false,
    preventDefault: () => { prevented = true; },
  } as any;

  controller.handleKeyDown(evUndo, {
    onUndo: () => { undoCalled = true; },
  });
  assert.equal(undoCalled, true);
  assert.equal(prevented, true);

  const evRedo = {
    target: {},
    ctrlKey: true,
    key: 'y',
    shiftKey: false,
    preventDefault: () => {},
  } as any;

  controller.handleKeyDown(evRedo, {
    onRedo: () => { redoCalled = true; },
  });
  assert.equal(redoCalled, true);
});

test('CanvasKeyboardController: toggles spacebar pan mode', () => {
  const controller = new CanvasKeyboardController();
  assert.equal(controller.isSpacePressed, false);

  let prevented = false;
  controller.handleKeyDown({
    target: {},
    code: 'Space',
    preventDefault: () => { prevented = true; },
  } as any, {});

  assert.equal(controller.isSpacePressed, true);
  assert.equal(prevented, true);

  controller.handleKeyUp({ code: 'Space' } as any);
  assert.equal(controller.isSpacePressed, false);
});
