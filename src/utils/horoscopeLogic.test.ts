import test from 'node:test';
import assert from 'node:assert/strict';
import {
  THEME_ACCENTS,
  VOLGOGRAD_CITIES,
  ZODIAC_LIST,
  classifyBotInput,
  computeDeterministicStats,
  describeWmoWeatherCode,
  findVolgogradCityInText,
  formatRuDate,
  getCacheKey,
  getMoscowDateKey,
  getMoscowTimeHHMM,
  hpaToMmHg,
  isValidVolgogradCity,
  normalizeThemeAccent,
  normalizeVolgogradCity,
  parseStoredProfiles,
  renderProgressBar,
  renderStars,
  shouldAutoDispatch,
  shouldAutoSendForProfile,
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

test('classifyBotInput matches horoscope and Volgograd weather triggers regardless of case/punctuation', () => {
  assert.equal(classifyBotInput('мой гороскоп на сегодня'), 'horoscope');
  assert.equal(classifyBotInput('  Мой Гороскоп На Сегодня! '), 'horoscope');
  assert.equal(classifyBotInput('🔮 Мой гороскоп на сегодня'), 'horoscope');
  assert.equal(classifyBotInput('/weather'), 'weather');
  assert.equal(classifyBotInput('Погода в Камышине'), 'weather');
  assert.equal(classifyBotInput('Волжский'), 'weather');
  assert.equal(classifyBotInput('/profile'), 'profile');
  assert.equal(classifyBotInput('👤 Профиль'), 'profile');
  assert.equal(classifyBotInput('утренняя рассылка'), 'mailing');
  assert.equal(classifyBotInput('/mailing'), 'mailing');
  assert.equal(classifyBotInput('привет'), 'unknown');
});

test('getMoscowDateKey and getMoscowTimeHHMM convert UTC instants to Europe/Moscow UTC+3', () => {
  // 2026-12-01T22:30:00Z is 2026-12-02 01:30 in Moscow (UTC+3)
  const instant = new Date('2026-12-01T22:30:00.000Z');
  assert.equal(getMoscowDateKey(instant), '2026-12-02');
  assert.equal(getMoscowTimeHHMM(instant), '01:30');
});

test('shouldAutoSendForProfile dispatches once per MSK day when enabled and time reached', () => {
  assert.equal(
    shouldAutoSendForProfile({
      profile: { autoSendEnabled: true, notifyTime: '08:00', lastSentMskDate: null },
      mskDate: '2026-12-02',
      mskHHMM: '08:15',
    }),
    true
  );
  assert.equal(
    shouldAutoSendForProfile({
      profile: { autoSendEnabled: true, notifyTime: '08:00', lastSentMskDate: '2026-12-02' },
      mskDate: '2026-12-02',
      mskHHMM: '09:00',
    }),
    false
  );
  assert.equal(
    shouldAutoSendForProfile({
      profile: { autoSendEnabled: true, notifyTime: '10:00', lastSentMskDate: null },
      mskDate: '2026-12-02',
      mskHHMM: '09:59',
    }),
    false
  );
  assert.equal(
    shouldAutoSendForProfile({
      profile: { autoSendEnabled: false, notifyTime: '08:00', lastSentMskDate: null },
      mskDate: '2026-12-02',
      mskHHMM: '09:00',
    }),
    false
  );
});

test('parseStoredProfiles filters invalid entries and normalizes themeColor', () => {
  const validJson = JSON.stringify([
    {
      id: 'u1',
      name: 'Алина',
      zodiacKey: 'leo',
      themeColor: 'emerald',
      autoSendEnabled: true,
      notifyTime: '08:00',
      lastSentMskDate: '2026-12-02',
      updatedAt: '2026-12-02T05:00:00.000Z',
    },
    {
      id: 'u2',
      name: 'Макс',
      zodiacKey: 'scorpio',
      autoSendEnabled: false,
      notifyTime: '09:00',
      lastSentMskDate: null,
      updatedAt: '2026-12-02T05:00:00.000Z',
    },
    { id: '', name: 'Broken', zodiacKey: 'bad' },
  ]);
  const parsed = parseStoredProfiles(validJson);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].name, 'Алина');
  assert.equal(parsed[0].themeColor, 'emerald');
  assert.equal(parsed[1].themeColor, 'blue');
  assert.deepEqual(parseStoredProfiles('not json'), []);
});

test('THEME_ACCENTS includes emerald, rose, and normalizes unknown shades to blue', () => {
  const keys = THEME_ACCENTS.map((t) => t.key);
  assert.ok(keys.includes('emerald'));
  assert.ok(keys.includes('rose'));
  assert.equal(normalizeThemeAccent('rose'), 'rose');
  assert.equal(normalizeThemeAccent('invalid'), 'blue');
});

test('VOLGOGRAD_CITIES strictly restricts selection to Volgograd Oblast cities and detects city names', () => {
  assert.ok(VOLGOGRAD_CITIES.length >= 15);
  for (const city of VOLGOGRAD_CITIES) {
    assert.ok(city.lat >= 47.0 && city.lat <= 51.5, `${city.name} lat out of Volgograd Oblast`);
    assert.ok(city.lon >= 41.5 && city.lon <= 47.5, `${city.name} lon out of Volgograd Oblast`);
  }
  assert.equal(isValidVolgogradCity('volgograd'), true);
  assert.equal(isValidVolgogradCity('kamyshin'), true);
  assert.equal(isValidVolgogradCity('moscow'), false);
  assert.equal(normalizeVolgogradCity('moscow'), 'volgograd');
  assert.equal(normalizeVolgogradCity('volzhsky'), 'volzhsky');
  assert.equal(findVolgogradCityInText('Какая погода в Камышине?'), 'kamyshin');
  assert.equal(findVolgogradCityInText('Калач-на-Дону'), 'kalach');
  assert.equal(findVolgogradCityInText('Москва'), null);
});

test('weather formatting helpers map WMO codes and convert hPa to mmHg', () => {
  assert.deepEqual(describeWmoWeatherCode(0), { icon: '☀️', description: 'Ясно' });
  assert.deepEqual(describeWmoWeatherCode(73), { icon: '❄️', description: 'Снег' });
  assert.equal(hpaToMmHg(1013.25), 760);
});

