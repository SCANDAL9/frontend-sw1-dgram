import test from 'node:test';
import assert from 'node:assert/strict';

export interface BoundingBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function alignElements(
  elements: BoundingBox[],
  alignment: 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom'
): BoundingBox[] {
  if (elements.length < 2) return elements;

  const minX = Math.min(...elements.map(e => e.x));
  const maxX = Math.max(...elements.map(e => e.x + e.width));
  const minY = Math.min(...elements.map(e => e.y));
  const maxY = Math.max(...elements.map(e => e.y + e.height));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return elements.map(elem => {
    switch (alignment) {
      case 'left':
        return { ...elem, x: minX };
      case 'center-x':
        return { ...elem, x: centerX - elem.width / 2 };
      case 'right':
        return { ...elem, x: maxX - elem.width };
      case 'top':
        return { ...elem, y: minY };
      case 'center-y':
        return { ...elem, y: centerY - elem.height / 2 };
      case 'bottom':
        return { ...elem, y: maxY - elem.height };
    }
  });
}

export function distributeElements(
  elements: BoundingBox[],
  direction: 'horizontal' | 'vertical'
): BoundingBox[] {
  if (elements.length < 3) return elements;

  const sorted = [...elements].sort((a, b) => (direction === 'horizontal' ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  if (direction === 'horizontal') {
    const totalSpan = (last.x + last.width) - first.x;
    const totalElementsWidth = sorted.reduce((sum, e) => sum + e.width, 0);
    const totalGap = totalSpan - totalElementsWidth;
    const gap = totalGap / (sorted.length - 1);

    let currentX = first.x;
    return sorted.map((elem, idx) => {
      if (idx === 0) {
        currentX += elem.width + gap;
        return { ...elem };
      }
      const newElem = { ...elem, x: currentX };
      currentX += elem.width + gap;
      return newElem;
    });
  } else {
    const totalSpan = (last.y + last.height) - first.y;
    const totalElementsHeight = sorted.reduce((sum, e) => sum + e.height, 0);
    const totalGap = totalSpan - totalElementsHeight;
    const gap = totalGap / (sorted.length - 1);

    let currentY = first.y;
    return sorted.map((elem, idx) => {
      if (idx === 0) {
        currentY += elem.height + gap;
        return { ...elem };
      }
      const newElem = { ...elem, y: currentY };
      currentY += elem.height + gap;
      return newElem;
    });
  }
}

test('alignElements: aligns bounding boxes to the left edge', () => {
  const elements: BoundingBox[] = [
    { id: '1', x: 100, y: 50, width: 120, height: 80 },
    { id: '2', x: 250, y: 150, width: 140, height: 90 },
    { id: '3', x: 80, y: 250, width: 100, height: 60 },
  ];

  const aligned = alignElements(elements, 'left');
  assert.equal(aligned[0].x, 80);
  assert.equal(aligned[1].x, 80);
  assert.equal(aligned[2].x, 80);
});

test('alignElements: centers bounding boxes vertically', () => {
  const elements: BoundingBox[] = [
    { id: '1', x: 100, y: 100, width: 100, height: 100 },
    { id: '2', x: 300, y: 300, width: 100, height: 100 },
  ];

  const aligned = alignElements(elements, 'center-y');
  // minY = 100, maxY = 400, centerY = 250, element y = 250 - 50 = 200
  assert.equal(aligned[0].y, 200);
  assert.equal(aligned[1].y, 200);
});

test('distributeElements: distributes elements evenly horizontally', () => {
  const elements: BoundingBox[] = [
    { id: '1', x: 0, y: 0, width: 100, height: 100 },
    { id: '2', x: 150, y: 0, width: 100, height: 100 },
    { id: '3', x: 500, y: 0, width: 100, height: 100 },
  ];

  const distributed = distributeElements(elements, 'horizontal');
  assert.equal(distributed[0].x, 0);
  assert.equal(distributed[1].x, 250);
  assert.equal(distributed[2].x, 500);
});
