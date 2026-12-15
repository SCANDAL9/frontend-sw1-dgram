import { test, expect } from '@playwright/test';

test.describe('Flujo 3: Asistente IA y Drawer de Chat', () => {
  test('Abre el cajón lateral del Asistente IA y muestra interfaz de chat', async ({ page }) => {
    await page.goto('/board/new');

    // Botón para abrir el asistente IA en la barra de herramientas
    const aiButton = page.locator('[data-agent-target="toolbar:open-studio"]');
    await expect(aiButton).toBeVisible();
    await aiButton.click();

    // El textarea para escribir al asistente debe volverse visible
    const textarea = page.locator('app-studio-drawer textarea');
    await expect(textarea).toBeVisible({ timeout: 10000 });

    // Escribir consulta al agente
    await textarea.fill('Crea una clase llamada Producto con precio float');
    await expect(textarea).toHaveValue('Crea una clase llamada Producto con precio float');
  });
});
