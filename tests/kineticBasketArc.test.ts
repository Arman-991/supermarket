import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KINETIC_ARC_DURATION_MS,
  buildKineticArcSpec,
  computeKineticThumbState,
} from '../src/components/ui/KineticBasketArc.tsx';
import { shouldShowFloatingBasketFAB } from '../src/utils/flyToBasket.ts';

test('buildKineticArcSpec produces valid quadratic Bezier SVG path with 110-150px upward arc lift', () => {
  const start = { x: 180, y: 420 };
  const end = { x: 64, y: 740 };
  const spec = buildKineticArcSpec(start, end);
  const lift = Math.min(start.y, end.y) - spec.control.y;

  assert.equal(KINETIC_ARC_DURATION_MS, 540);
  assert.ok(lift >= 110 && lift <= 150, `expected lift in [110,150], got ${lift}`);
  assert.match(spec.svgPathD, /^M 180\.0 420\.0 Q -?\d+\.\d -?\d+\.\d 64\.0 740\.0$/);
  assert.ok(spec.approxLength > 100);
});

test('computeKineticThumbState shrinks smoothly (1.05->0.42), sweeps tilt (-16->+14), and fades dashed trail', () => {
  const startState = computeKineticThumbState(0, 0);
  const midState = computeKineticThumbState(0.5, 0.5);
  const endState = computeKineticThumbState(1, 1);

  assert.ok(Math.abs(startState.scale - 1.05) < 0.001);
  assert.ok(Math.abs(endState.scale - 0.42) < 0.001);
  assert.ok(startState.scale > midState.scale);
  assert.ok(midState.scale > endState.scale);
  assert.equal(startState.tiltDeg, -16);
  assert.equal(endState.tiltDeg, 14);
  assert.equal(startState.trailOpacity, 0);
  assert.ok(midState.trailOpacity > 0.2);
  assert.equal(endState.trailOpacity, 0);
});

test('shouldShowFloatingBasketFAB strictly hides FAB on Main Launch Hub even when cartCount > 0', () => {
  assert.equal(
    shouldShowFloatingBasketFAB({
      isAdminRoute: false,
      isCartOpen: false,
      activeDepartment: null,
      totalItems: 3,
    }),
    false
  );

  assert.equal(
    shouldShowFloatingBasketFAB({
      isAdminRoute: false,
      isCartOpen: false,
      activeDepartment: 'grocery',
      totalItems: 2,
    }),
    true
  );

  assert.equal(
    shouldShowFloatingBasketFAB({
      isAdminRoute: false,
      isCartOpen: false,
      activeDepartment: 'food-restaurants',
      totalItems: 1,
    }),
    true
  );
});
