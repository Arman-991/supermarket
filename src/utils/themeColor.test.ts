import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_COLOR,
  getDepartmentHeaderGradientClass,
  getDepartmentThemeColor,
  syncDocumentThemeColor,
} from './themeColor.ts';

test('getDepartmentThemeColor returns exact status bar colors for all 6 departments and hub fallback', () => {
  assert.equal(getDepartmentThemeColor(null), '#059669');
  assert.equal(getDepartmentThemeColor(undefined), DEFAULT_THEME_COLOR);
  assert.equal(getDepartmentThemeColor('grocery'), '#059669');
  assert.equal(getDepartmentThemeColor('food-restaurants'), '#EA580C');
  assert.equal(getDepartmentThemeColor('clothes'), '#1E293B');
  assert.equal(getDepartmentThemeColor('cosmetics'), '#9D174D');
  assert.equal(getDepartmentThemeColor('home'), '#78350F');
  assert.equal(getDepartmentThemeColor('electronics'), '#0F172A');
});

test('getDepartmentHeaderGradientClass starts with the exact matching top color for every department', () => {
  const departments = [
    'grocery',
    'food-restaurants',
    'clothes',
    'cosmetics',
    'home',
    'electronics',
  ] as const;

  for (const dept of departments) {
    const color = getDepartmentThemeColor(dept);
    const gradient = getDepartmentHeaderGradientClass(dept);
    assert.ok(
      gradient.includes(`from-[${color}]`),
      `Expected ${dept} gradient (${gradient}) to start from ${color}`
    );
  }
});

test('syncDocumentThemeColor updates existing meta[name="theme-color"] and creates one when absent', () => {
  const attrs = new Map<string, string>();
  let appended = false;
  const createdMeta = {
    setAttribute(name: string, value: string) {
      attrs.set(name, value);
    },
    getAttribute(name: string) {
      return attrs.get(name) ?? null;
    },
  };
  let cssVarValue = '';
  const fakeDoc = {
    head: {
      querySelector(selector: string) {
        if (selector === 'meta[name="theme-color"]' && appended) {
          return createdMeta;
        }
        return null;
      },
      appendChild() {
        appended = true;
      },
    },
    documentElement: {
      style: {
        setProperty(name: string, value: string) {
          if (name === '--status-bar-color') cssVarValue = value;
        },
      },
    },
    createElement() {
      return createdMeta;
    },
  };

  // First call creates the meta tag
  assert.equal(syncDocumentThemeColor('#EA580C', fakeDoc), '#EA580C');
  assert.equal(appended, true);
  assert.equal(attrs.get('name'), 'theme-color');
  assert.equal(attrs.get('content'), '#EA580C');
  assert.equal(cssVarValue, '#EA580C');

  // Second call updates the existing meta tag in place
  assert.equal(syncDocumentThemeColor('#9D174D', fakeDoc), '#9D174D');
  assert.equal(attrs.get('content'), '#9D174D');
  assert.equal(cssVarValue, '#9D174D');

  // Invalid color falls back cleanly to DEFAULT_THEME_COLOR
  assert.equal(syncDocumentThemeColor('not-a-color', fakeDoc), '#059669');
  assert.equal(attrs.get('content'), '#059669');
});
