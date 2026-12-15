import test from 'node:test';
import assert from 'node:assert/strict';

// Isolated mock implementation to test logic independently of Angular dependency injection
class MockProactivityService {
  private readonly COOLDOWN_MS = 60_000;
  private lastInterventionTime = 0;
  private consecutiveErrors = 0;
  private emptyBoardPrompted = false;

  activeHint: any = null;

  canTriggerProactive(currentTime = Date.now()): boolean {
    return currentTime - this.lastInterventionTime >= this.COOLDOWN_MS;
  }

  checkEmptyBoard(entityCount: number, currentTime = Date.now()): void {
    if (entityCount === 0 && !this.emptyBoardPrompted && this.canTriggerProactive(currentTime)) {
      this.emptyBoardPrompted = true;
      this.triggerHint({
        id: 'empty-board-welcome',
        title: 'Lienzo listo para modelar',
        message: 'Puedes crear clases...',
        actionType: 'create_class',
        createdAt: currentTime,
      }, currentTime);
    }
  }

  recordOperationError(reason?: string, currentTime = Date.now()): void {
    this.consecutiveErrors++;
    if (this.consecutiveErrors >= 2 && this.canTriggerProactive(currentTime)) {
      this.consecutiveErrors = 0;
      this.triggerHint({
        id: 'repeated-error-assistance',
        title: '¿Necesitas ayuda con el modelado?',
        message: reason || 'Detecté varias operaciones fallidas...',
        actionType: 'open_chat',
        createdAt: currentTime,
      }, currentTime);
    }
  }

  recordOperationSuccess(): void {
    this.consecutiveErrors = 0;
  }

  private triggerHint(hint: any, currentTime: number): void {
    this.lastInterventionTime = currentTime;
    this.activeHint = hint;
  }

  dismissHint(): void {
    this.activeHint = null;
  }
}

test('Punto 20: Proactividad Controlada - Regla 1 (Primer Tablero)', () => {
  const service = new MockProactivityService();
  const t0 = 100000;

  // Board with 0 entities triggers welcome hint
  service.checkEmptyBoard(0, t0);
  assert.ok(service.activeHint !== null);
  assert.equal(service.activeHint.id, 'empty-board-welcome');
  assert.equal(service.activeHint.actionType, 'create_class');

  // Dismiss hint
  service.dismissHint();
  assert.equal(service.activeHint, null);

  // Subsequent call does not trigger again even if 0 entities (only once for first board)
  service.checkEmptyBoard(0, t0 + 70_000);
  assert.equal(service.activeHint, null);
});

test('Punto 20: Proactividad Controlada - Regla 2 (Error Reiterado con Cooldown de 60s)', () => {
  const service = new MockProactivityService();
  const t0 = 100000;

  // 1st error does not trigger hint
  service.recordOperationError('Validation failed', t0);
  assert.equal(service.activeHint, null);

  // Success resets counter
  service.recordOperationSuccess();
  service.recordOperationError('Syntax error', t0);
  assert.equal(service.activeHint, null);

  // 2nd consecutive error triggers hint
  service.recordOperationError('Duplicate key', t0);
  assert.ok(service.activeHint !== null);
  assert.equal(service.activeHint.id, 'repeated-error-assistance');
  assert.equal(service.activeHint.actionType, 'open_chat');

  // Dismiss
  service.dismissHint();

  // Next errors within cooldown period (e.g. 30 seconds later) MUST be throttled
  service.recordOperationError('Err1', t0 + 30_000);
  service.recordOperationError('Err2', t0 + 30_000);
  assert.equal(service.activeHint, null, 'Must respect 60s cooldown');

  // After 60s cooldown passes, 2 errors trigger again
  service.recordOperationError('Err3', t0 + 65_000);
  assert.ok(service.activeHint !== null, 'Triggers after cooldown has expired');
  assert.equal(service.activeHint.id, 'repeated-error-assistance');
});
