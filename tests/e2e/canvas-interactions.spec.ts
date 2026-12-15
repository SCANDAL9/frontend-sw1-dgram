import { test, expect } from '@playwright/test';

test.describe('Flujo 2: Interacciones en Canvas y Creación de Entidades', () => {
  test('Navega a un nuevo lienzo y crea una entidad Clase UML', async ({ page }) => {
    // Ingresar al lienzo en modo local
    await page.goto('/board/new');

    // Verificar que la barra de herramientas cargue
    const toolbar = page.locator('app-toolbar');
    await expect(toolbar).toBeVisible();

    // Botón de creación de clase
    const createClassBtn = page.locator('[data-agent-target="toolbar:create-entity"]');
    await expect(createClassBtn).toBeVisible();

    // Contar entidades iniciales antes de crear
    const initialNodes = await page.locator('app-table-node').count();

    // Click para crear una clase directamente
    await createClassBtn.click();

    // Debe renderizarse un nuevo nodo de clase en el canvas
    await expect(page.locator('app-table-node')).toHaveCount(initialNodes + 1);

    // El nodo de clase debe tener título editable o contenido
    const lastNode = page.locator('app-table-node').last();
    await expect(lastNode).toBeVisible();
  });
});
