import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOLD_TO_DELETE_DURATION_MS,
  computeClockHandAngles,
  computeDraggedSlotMinutes,
  computeHoldProgress,
  evaluateSwipeCommit,
  formatDeliverySlotParts,
  snapDeliverySlotMinutes,
} from '../src/utils/tactileMath';

test('snapDeliverySlotMinutes clamps to 9:00 AM – 11:45 PM and snaps to 15-minute steps', () => {
  assert.equal(snapDeliverySlotMinutes(400), 540); // 9:00 AM floor
  assert.equal(snapDeliverySlotMinutes(1500), 1425); // 11:45 PM ceiling
  assert.equal(snapDeliverySlotMinutes(608), 615); // 10:08 -> 10:15
  assert.equal(snapDeliverySlotMinutes(607), 600); // 10:07 -> 10:00
});

test('computeDraggedSlotMinutes maps 24px vertical drag to 15 minutes', () => {
  // Drag up 48px -> +30 min
  assert.equal(computeDraggedSlotMinutes(600, -48), 630);
  // Drag down 24px -> -15 min
  assert.equal(computeDraggedSlotMinutes(600, 24), 585);
});

test('computeClockHandAngles rotates hour and minute hands accurately', () => {
  assert.deepEqual(computeClockHandAngles(9 * 60), {
    hourDeg: 270,
    minuteDeg: 0,
  });
  assert.deepEqual(computeClockHandAngles(12 * 60 + 30), {
    hourDeg: 15,
    minuteDeg: 180,
  });
});

test('formatDeliverySlotParts formats 12-hour slots cleanly', () => {
  assert.equal(formatDeliverySlotParts(9 * 60).label, '9:00 AM');
  assert.equal(formatDeliverySlotParts(12 * 60 + 15).label, '12:15 PM');
  assert.equal(formatDeliverySlotParts(23 * 60 + 45).label, '11:45 PM');
});

test('evaluateSwipeCommit respects LTR and RTL swipe directions and velocity flicks', () => {
  // LTR swipe left past 33%
  assert.equal(
    evaluateSwipeCommit({
      deltaX: -120,
      rowWidth: 320,
      velocityPxPerMs: -0.1,
      isRtl: false,
    }).shouldCommit,
    true
  );
  // LTR short slow pull springs back
  assert.equal(
    evaluateSwipeCommit({
      deltaX: -45,
      rowWidth: 320,
      velocityPxPerMs: -0.15,
      isRtl: false,
    }).shouldCommit,
    false
  );
  // RTL swipe right fast flick commits
  assert.equal(
    evaluateSwipeCommit({
      deltaX: 55,
      rowWidth: 320,
      velocityPxPerMs: 0.72,
      isRtl: true,
    }).shouldCommit,
    true
  );
  // RTL swipe wrong direction (left) does not reveal
  assert.equal(
    evaluateSwipeCommit({
      deltaX: -140,
      rowWidth: 320,
      velocityPxPerMs: -0.9,
      isRtl: true,
    }).shouldCommit,
    false
  );
});

test('computeHoldProgress clamps elapsed hold time cleanly to [0, 1]', () => {
  assert.equal(computeHoldProgress(0), 0);
  assert.equal(computeHoldProgress(450, HOLD_TO_DELETE_DURATION_MS), 0.5);
  assert.equal(computeHoldProgress(900, HOLD_TO_DELETE_DURATION_MS), 1);
  assert.equal(computeHoldProgress(1200, HOLD_TO_DELETE_DURATION_MS), 1);
});
