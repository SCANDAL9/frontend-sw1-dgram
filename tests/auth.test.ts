import test from 'node:test';
import assert from 'node:assert/strict';

// Validadores emulados del frontend
const EMAIL_REGEX = /^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$/;

function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim().toLowerCase());
}

function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    /[a-zA-Z]/.test(password) &&
    /\d/.test(password)
  );
}

function isValidFullName(name: string): boolean {
  return name.trim().length >= 2;
}

// Emulación de almacenamiento seguro de tokens
class MockTokenStorage {
  private store = new Map<string, string>();

  setItem(key: string, value: string) {
    this.store.set(key, value);
  }

  getItem(key: string): string | null {
    return this.store.get(key) || null;
  }

  removeItem(key: string) {
    this.store.delete(key);
  }

  clear() {
    this.store.clear();
  }
}

test('AuthValidation: email format validation works accurately', () => {
  assert.equal(isValidEmail('user@example.com'), true);
  assert.equal(isValidEmail('user.name+tag@sub.domain.org'), true);
  assert.equal(isValidEmail('  valid@domain.co  '), true);

  assert.equal(isValidEmail('plainaddress'), false);
  assert.equal(isValidEmail('@missingusername.com'), false);
  assert.equal(isValidEmail('user@.com'), false);
  assert.equal(isValidEmail('user@domain'), false);
  assert.equal(isValidEmail(''), false);
});

test('AuthValidation: password strength policy requires 8+ chars with letters and digits', () => {
  assert.equal(isValidPassword('Password123'), true);
  assert.equal(isValidPassword('Str0ngP@ss!'), true);
  assert.equal(isValidPassword('8chars1A'), true);

  // Demasiado corta (< 8)
  assert.equal(isValidPassword('Short1'), false);
  // Sin números
  assert.equal(isValidPassword('OnlyLettersHere'), false);
  // Sin letras
  assert.equal(isValidPassword('1234567890'), false);
  assert.equal(isValidPassword(''), false);
});

test('AuthValidation: full name length and trimming', () => {
  assert.equal(isValidFullName('Alice Wonderland'), true);
  assert.equal(isValidFullName('Bo'), true);
  assert.equal(isValidFullName('  Carlos  '), true);

  assert.equal(isValidFullName(''), false);
  assert.equal(isValidFullName(' '), false);
  assert.equal(isValidFullName('A'), false);
});

test('AuthStorage: token and refresh token session persistence', () => {
  const storage = new MockTokenStorage();
  const tokenKey = 'dgram_auth_token';
  const refreshKey = 'dgram_refresh_token';
  const userKey = 'dgram_auth_user';

  const mockUser = {
    id: 'usr-123',
    email: 'test@dgram.io',
    full_name: 'Test User',
    avatar_url: 'https://example.com/avatar.png',
  };

  // Guardar sesión
  storage.setItem(tokenKey, 'access.jwt.token');
  storage.setItem(refreshKey, 'refresh.jwt.token');
  storage.setItem(userKey, JSON.stringify(mockUser));

  // Recuperar sesión
  assert.equal(storage.getItem(tokenKey), 'access.jwt.token');
  assert.equal(storage.getItem(refreshKey), 'refresh.jwt.token');
  const restoredUser = JSON.parse(storage.getItem(userKey)!);
  assert.equal(restoredUser.id, 'usr-123');
  assert.equal(restoredUser.email, 'test@dgram.io');

  // Cerrar sesión
  storage.removeItem(tokenKey);
  storage.removeItem(refreshKey);
  storage.removeItem(userKey);

  assert.equal(storage.getItem(tokenKey), null);
  assert.equal(storage.getItem(refreshKey), null);
  assert.equal(storage.getItem(userKey), null);
});

test('AuthGuard: blocks unauthenticated access and permits authenticated user', () => {
  let isAuthenticated = false;
  let modalOpened = false;

  function runGuard(): boolean {
    if (isAuthenticated) {
      return true;
    }
    modalOpened = true;
    return false;
  }

  // Usuario no logueado
  assert.equal(runGuard(), false);
  assert.equal(modalOpened, true);

  // Usuario logueado
  isAuthenticated = true;
  modalOpened = false;
  assert.equal(runGuard(), true);
  assert.equal(modalOpened, false);
});

test('AuthInterceptor: refresh token rotation on 401 response', async () => {
  let accessToken = 'expired_access_token';
  let refreshToken = 'valid_refresh_token';
  let refreshAttempts = 0;

  async function mockApiCall(token: string): Promise<{ status: number; data?: string }> {
    if (token === 'expired_access_token') {
      return { status: 401 };
    }
    return { status: 200, data: 'secure_data' };
  }

  async function mockRefresh(refToken: string): Promise<{ access_token: string; refresh_token: string }> {
    refreshAttempts++;
    if (refToken === 'valid_refresh_token') {
      return { access_token: 'new_access_token', refresh_token: 'new_refresh_token' };
    }
    throw new Error('Invalid refresh token');
  }

  // Primera llamada con token expirado
  let res = await mockApiCall(accessToken);
  assert.equal(res.status, 401);

  // Interceptor detecta 401, renueva token y reintenta
  if (res.status === 401 && refreshToken) {
    const newTokens = await mockRefresh(refreshToken);
    accessToken = newTokens.access_token;
    refreshToken = newTokens.refresh_token;
    res = await mockApiCall(accessToken);
  }

  assert.equal(res.status, 200);
  assert.equal(res.data, 'secure_data');
  assert.equal(refreshAttempts, 1);
  assert.equal(accessToken, 'new_access_token');
  assert.equal(refreshToken, 'new_refresh_token');
});
