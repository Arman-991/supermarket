import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DepartmentId } from '../types/grocery';
import {
  FLY_ARC_LIFT_PX,
  FLY_SCALE_END,
  FLY_SCALE_START,
  computeFlightArcControlPoint,
  computeFlightVisualState,
  computeQuadraticBezierPoint,
  easeFlightProgress,
  shouldShowFloatingBasketFAB,
} from './flyToBasket';

const ALL_SIX_DEPARTMENTS: DepartmentId[] = [
  'grocery',
  'food-restaurants',
  'clothes',
  'cosmetics',
  'home',
  'electronics',
];

describe('flyToBasket curve math & FloatingBasketFAB visibility', () => {
  it('starts at exact launch point and lands at exact target point', () => {
    const start = { x: 110, y: 260 };
    const end = { x: 346, y: 740 };
    const ctrl = computeFlightArcControlPoint(start, end);

    const pStart = computeQuadraticBezierPoint(0, start, ctrl, end);
    const pEnd = computeQuadraticBezierPoint(1, start, ctrl, end);

    assert.equal(pStart.x, start.x);
    assert.equal(pStart.y, start.y);
    assert.equal(pEnd.x, end.x);
    assert.equal(pEnd.y, end.y);
  });

  it('uses controlY = Math.min(startY, endY) - 110 and curves upward first', () => {
    const start = { x: 120, y: 300 };
    const end = { x: 350, y: 720 };
    const ctrl = computeFlightArcControlPoint(start, end);

    assert.equal(ctrl.y, Math.min(start.y, end.y) - FLY_ARC_LIFT_PX);
    assert.equal(ctrl.y, 190);

    const earlyPoint = computeQuadraticBezierPoint(0.15, start, ctrl, end);
    assert.ok(
      earlyPoint.y < start.y,
      'flying thumbnail should initially arc upward before descending'
    );
  });

  it('scales cleanly from 1.1 to 0.32 and fades on final entry', () => {
    const startState = computeFlightVisualState(0, 0);
    const midState = computeFlightVisualState(0.5, 0.5);
    const endState = computeFlightVisualState(1, 1);

    assert.equal(startState.scale, FLY_SCALE_START);
    assert.equal(startState.opacity, 1);
    assert.ok(midState.scale < FLY_SCALE_START && midState.scale > FLY_SCALE_END);
    assert.equal(midState.opacity, 1);
    assert.equal(Number(endState.scale.toFixed(2)), FLY_SCALE_END);
    assert.ok(endState.opacity < 0.5);
  });

  it('clamps easing progress cleanly between 0 and 1', () => {
    assert.equal(easeFlightProgress(-0.2), 0);
    assert.equal(easeFlightProgress(0), 0);
    assert.equal(easeFlightProgress(0.5), 0.5);
    assert.equal(easeFlightProgress(1), 1);
    assert.equal(easeFlightProgress(1.5), 1);
  });

  it('hides FloatingBasketFAB on Splash, Onboarding, Main Launch Hub, and empty cart', () => {
    // Hidden on Splash even with items inside Supermarket
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isSplashVisible: true,
        isCartOpen: false,
        activeDepartment: 'grocery',
        activeView: 'market',
        hasActiveCategoryOrFilter: false,
        totalItems: 3,
      }),
      false
    );

    // Hidden during First-Time Onboarding
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isOnboardingVisible: true,
        isCartOpen: false,
        activeDepartment: 'grocery',
        activeView: 'market',
        totalItems: 3,
      }),
      false
    );

    // Hidden on Main Launch Hub even when cartCount > 0 from a previous visit
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: false,
        activeDepartment: null,
        totalItems: 4,
      }),
      false
    );

    // Hidden everywhere when totalItems is 0
    for (const dept of ALL_SIX_DEPARTMENTS) {
      assert.equal(
        shouldShowFloatingBasketFAB({
          isAdminRoute: false,
          isCartOpen: false,
          activeDepartment: dept,
          activeView: 'market',
          hasActiveCategoryOrFilter: false,
          totalItems: 0,
        }),
        false,
        `expected FloatingBasketFAB hidden on ${dept} with 0 items`
      );
    }
  });

  it('shows FloatingBasketFAB when totalItems > 0 across ALL 6 departments (including Supermarket store view, CategoryView, Categories, and Lists)', () => {
    // All 6 departments (including Supermarket 'grocery' main store view with Flash Deals & categories)
    for (const dept of ALL_SIX_DEPARTMENTS) {
      assert.equal(
        shouldShowFloatingBasketFAB({
          isAdminRoute: false,
          isCartOpen: false,
          activeDepartment: dept,
          activeView: 'market',
          hasActiveCategoryOrFilter: false,
          totalItems: 2,
        }),
        true,
        `expected FloatingBasketFAB visible on ${dept} with items`
      );
    }

    // Supermarket CategoryView / active search / deals
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: false,
        activeDepartment: 'grocery',
        activeView: 'market',
        hasActiveCategoryOrFilter: true,
        totalItems: 1,
      }),
      true
    );

    // Supermarket Categories and Lists views
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: false,
        activeDepartment: 'grocery',
        activeView: 'categories',
        totalItems: 2,
      }),
      true
    );
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: false,
        activeDepartment: 'grocery',
        activeView: 'quicklist',
        totalItems: 2,
      }),
      true
    );
  });

  it('hides FloatingBasketFAB on /admin, /driver, when Cart drawer is open, and on Checkout', () => {
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: true,
        isCartOpen: false,
        isCheckoutOpen: false,
        activeDepartment: 'grocery',
        activeView: 'categories',
        totalItems: 3,
      }),
      false
    );
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isDriverRoute: true,
        isCartOpen: false,
        isCheckoutOpen: false,
        activeDepartment: 'grocery',
        activeView: 'categories',
        totalItems: 3,
      }),
      false
    );
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: true,
        isCheckoutOpen: false,
        activeDepartment: 'clothes',
        totalItems: 3,
      }),
      false
    );
    assert.equal(
      shouldShowFloatingBasketFAB({
        isAdminRoute: false,
        isCartOpen: false,
        isCheckoutOpen: true,
        activeDepartment: 'food-restaurants',
        totalItems: 3,
      }),
      false
    );
  });
});
