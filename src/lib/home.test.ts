import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateComboSavings,
  DEFAULT_HOME_SECTIONS,
  deriveInitials,
  extractReviewerCity,
  sortAndFilterHomeSections,
} from './home-config';
import type { ProductDTO } from './catalog';

test('sortAndFilterHomeSections respects custom order and enabled toggles', () => {
  const sorted = sortAndFilterHomeSections([
    { key: 'faq', enabled: true, order: 1 },
    { key: 'hero', enabled: true, order: 2 },
    { key: 'newsletter', enabled: false, order: 3 },
  ]);

  assert.equal(sorted[0].key, 'faq');
  assert.equal(sorted[1].key, 'hero');
  assert.equal(sorted.some((s) => s.key === 'newsletter'), false);
  // Missing canonical sections are still appended in order
  assert.equal(sorted.some((s) => s.key === 'bestsellers'), true);
});

test('sortAndFilterHomeSections falls back to full default list when empty', () => {
  const sorted = sortAndFilterHomeSections([]);
  assert.equal(sorted.length, DEFAULT_HOME_SECTIONS.length);
  assert.equal(sorted[0].key, 'hero');
  assert.equal(sorted[sorted.length - 1].key, 'newsletter');
});

test('extractReviewerCity splits city from comma-formatted author name', () => {
  assert.deepEqual(extractReviewerCity('Meera Rathore, Jaipur'), {
    name: 'Meera Rathore',
    city: 'Jaipur',
  });
  assert.deepEqual(extractReviewerCity('Vikram Joshi', 'Pune'), {
    name: 'Vikram Joshi',
    city: 'Pune',
  });
  assert.deepEqual(extractReviewerCity('Sunita Devi'), {
    name: 'Sunita Devi',
    city: 'Verified Home Kitchen',
  });
});

test('deriveInitials extracts clean two-letter monogram', () => {
  assert.equal(deriveInitials('Meera Rathore'), 'MR');
  assert.equal(deriveInitials('Ananya'), 'AN');
  assert.equal(deriveInitials(''), 'RA');
});

test('calculateComboSavings derives MRP minus selling price', () => {
  const sampleCombo = {
    variants: [
      { id: 1, productId: 1, weightLabel: 'Set of 3', sku: 'S3', price: 799, mrp: 950, stock: 10, active: true },
    ],
  } as unknown as ProductDTO;

  assert.equal(calculateComboSavings(sampleCombo), 151);
});
