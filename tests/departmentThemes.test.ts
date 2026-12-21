import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEPARTMENT_THEMES,
  getDepartmentTheme,
  resolveDepartmentThemeId,
} from '../src/styles/departmentThemes.ts';
import { DEPARTMENT_IDS } from '../src/utils/departmentsLogic.ts';

describe('Department Theme Engine (Part 3)', () => {
  it('defines a complete theme for every one of the 12 departments', () => {
    for (const deptId of DEPARTMENT_IDS) {
      const theme = getDepartmentTheme(deptId);
      assert.equal(theme.id, deptId);
      assert.ok(theme.pageBgHex.startsWith('#'));
      assert.ok(theme.ambientBackdropImage.startsWith('/backgrounds/ambient-'));
      assert.ok(theme.cardClass.length > 10);
      assert.ok(theme.headerSurfaceClass.length > 10);
      assert.ok(theme.gridClass.length > 0);
    }
    assert.equal(Object.keys(DEPARTMENT_THEMES).length, 12);
  });

  it('resolves common department aliases cleanly and falls back to grocery', () => {
    assert.equal(resolveDepartmentThemeId('food'), 'food-restaurants');
    assert.equal(resolveDepartmentThemeId('restaurants'), 'food-restaurants');
    assert.equal(resolveDepartmentThemeId('sweets'), 'sweets-nuts');
    assert.equal(resolveDepartmentThemeId('bakery'), 'sweets-nuts');
    assert.equal(resolveDepartmentThemeId('flowers'), 'flowers-gifts');
    assert.equal(resolveDepartmentThemeId('baby'), 'baby-toys');
    assert.equal(resolveDepartmentThemeId('pets'), 'pet-shop');
    assert.equal(resolveDepartmentThemeId('unknown-dept'), 'grocery');
    assert.equal(resolveDepartmentThemeId(null), 'grocery');
  });

  it('backs every department with a real lightweight WebP ambient backdrop (< 25 KB on disk)', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const deptId of DEPARTMENT_IDS) {
      const theme = getDepartmentTheme(deptId);
      assert.ok(
        theme.ambientBackdropImage.endsWith('.webp'),
        `${deptId} should use WebP ambient backdrop`
      );
      const diskPath = path.join(publicDir, theme.ambientBackdropImage.replace(/^\//, ''));
      assert.ok(
        fs.existsSync(diskPath),
        `Missing ambient backdrop asset for ${deptId}: ${diskPath}`
      );
      const stat = fs.statSync(diskPath);
      assert.ok(stat.size > 500, `${deptId} backdrop file should be a real image`);
      assert.ok(
        stat.size < 25 * 1024,
        `${deptId} ambient backdrop (${stat.size} bytes) must be strictly under 25 KB`
      );
    }
  });

  it('enforces anti-cookie-cutter visual personality across flagship departments', () => {
    const grocery = getDepartmentTheme('grocery');
    const sweets = getDepartmentTheme('sweets-nuts');
    const food = getDepartmentTheme('food-restaurants');
    const electronics = getDepartmentTheme('electronics');
    const flowers = getDepartmentTheme('flowers-gifts');
    const pharmacy = getDepartmentTheme('pharmacy');

    // Grocery — Light Frosted Fresh Market
    assert.equal(grocery.cardVariant, 'frosted-fresh');
    assert.equal(grocery.pageBgHex, '#F7FAF8');
    assert.equal(grocery.pricePresentation, 'pomegranate');
    assert.equal(grocery.gridMode, 'masonry');
    assert.equal(grocery.isDark, false);
    assert.ok(grocery.cardClass.includes('backdrop-blur-md'));

    // Sweets & Bakery — Warm Craft Market
    assert.equal(sweets.cardVariant, 'warm-craft');
    assert.equal(sweets.pageBgHex, '#FAF5E8');
    assert.equal(sweets.hasAwningTrim, true);
    assert.equal(sweets.showCraftStamp, true);
    assert.equal(sweets.pricePresentation, 'wheat-pill');
    assert.equal(sweets.gridMode, 'structured');

    // Food & Restaurants — Dark Culinary Night Market
    assert.equal(food.cardVariant, 'dark-culinary');
    assert.equal(food.pageBgHex, '#0E1311');
    assert.equal(food.isDark, true);

    // Electronics — Deliberately sharper corners & technical grid
    assert.equal(electronics.cardVariant, 'technical-sharp');
    assert.ok(electronics.cardClass.includes('rounded-xl'));
    assert.equal(electronics.gridMode, 'technical');
    assert.ok(!grocery.cardClass.includes('rounded-xl'));

    // Flowers — Editorial gallery framing
    assert.equal(flowers.cardVariant, 'floral-editorial');
    assert.ok(flowers.cardClass.includes('rounded-[24px]'));
    assert.equal(flowers.gridMode, 'gallery');

    // Pharmacy — Clinical crisp white
    assert.equal(pharmacy.cardVariant, 'clinical');
    assert.equal(pharmacy.pageBgHex, '#F2F8F9');
  });
});
