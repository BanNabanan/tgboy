import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZODIAC_LIST,
  computeDeterministicStats,
  formatRuDate,
  getCacheKey,
  renderProgressBar,
  renderStars,
  shouldAutoDispatch,
} from './horoscopeLogic';

test('contains all 12 zodiac signs with Russian names', () => {
  assert.equal(ZODIAC_LIST.length, 12);
  assert.equal(ZODIAC_LIST[0].ruName, 'Овен');
  assert.equal(ZODIAC_LIST[11].ruName, 'Рыбы');
});

test('computeDeterministicStats is static within the same day and changes across days', () => {
  const day1First = computeDeterministicStats('2026-12-01', 'leo');
  const day1Second = computeDeterministicStats('2026-12-01', 'leo');
  const day2 = computeDeterministicStats('2026-12-02', 'leo');

  assert.deepEqual(day1First, day1Second);
  assert.notDeepEqual(day1First, day2);
  assert.ok(day1First.energyPct >= 58 && day1First.energyPct <= 98);
  assert.ok(day1First.luckPct >= 62 && day1First.luckPct <= 98);
  assert.ok(day1First.loveScore >= 3.2 && day1First.loveScore <= 5.0);
});

test('getCacheKey formats date and sign consistently', () => {
  assert.equal(getCacheKey('2026-12-01', 'scorpio'), '2026-12-01:scorpio');
});

test('formatRuDate renders readable Russian date and weekday', () => {
  assert.equal(formatRuDate('2026-12-01'), '1 декабря 2026, вторник');
});

test('renderProgressBar and renderStars render expected character widths', () => {
  assert.equal(renderProgressBar(80, 10), '████████░░');
  assert.equal(renderStars(4.2), '★★★★☆');
});

test('shouldAutoDispatch prevents duplicate daily sends and respects active toggle', () => {
  assert.equal(
    shouldAutoDispatch({
      notifyTime: '08:00',
      currentHHMM: '08:00',
      lastSentDate: null,
      todayStr: '2026-12-01',
      isActive: true,
    }),
    true
  );

  assert.equal(
    shouldAutoDispatch({
      notifyTime: '08:00',
      currentHHMM: '08:00',
      lastSentDate: '2026-12-01',
      todayStr: '2026-12-01',
      isActive: true,
    }),
    false
  );

  assert.equal(
    shouldAutoDispatch({
      notifyTime: '08:00',
      currentHHMM: '08:00',
      lastSentDate: null,
      todayStr: '2026-12-01',
      isActive: false,
    }),
    false
  );
});
