import { test, expect } from '@playwright/test';

test.describe('Flujo 1: Autenticación y Modal de Acceso', () => {
  test('Abre modal de inicio de sesión y permite alternar entre login y registro', async ({ page }) => {
    await page.goto('/');

    // Verificar título en topbar
    await expect(page.locator('text=dgram').first()).toBeVisible();

    // Abrir modal de autenticación si el botón de login está presente
    const loginButton = page.getByRole('button', { name: 'Iniciar Sesión' }).first();
    await expect(loginButton).toBeVisible();
    await loginButton.click();

    // Los inputs de correo y contraseña dentro del modal deben ser visibles
    const emailInput = page.locator('input[name="email"]');
    const passwordInput = page.locator('input[name="password"]');
    await expect(emailInput).toBeVisible();
    await expect(passwordInput).toBeVisible();

    // Cambiar a pestaña de Registrarse
    const registerTab = page.getByRole('button', { name: 'Registrarse' }).first();
    await registerTab.click();

    // Campo de nombre completo debe aparecer en modo registro
    const nameInput = page.locator('input[name="full_name"]');
    await expect(nameInput).toBeVisible();

    // Cerrar modal haciendo click en el botón de cierre
    const closeBtn = page.locator('app-auth-modal button svg line').first();
    await closeBtn.click();
    await expect(emailInput).not.toBeVisible();
  });
});
