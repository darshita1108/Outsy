import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  ageOn,
  combineLocalDateTime,
  dateOfBirthSchema,
  makeEditPlanSchema,
  parseLocalDate,
  parseTime,
  resolvePlanEnd,
  toLocalDateString,
  validatePlanStart,
} from '../../src/lib/validation.ts';
import { normalizeCityName, parsePhotonResults } from '../../src/lib/geocoding.ts';

test('parseLocalDate rejects impossible and malformed dates', () => {
  assert.equal(parseLocalDate('2026-02-30'), null);
  assert.equal(parseLocalDate('2026-13-01'), null);
  assert.equal(parseLocalDate('26-01-01'), null);
  assert.equal(parseLocalDate(''), null);
  assert.equal(toLocalDateString(parseLocalDate('2024-02-29')!), '2024-02-29');
});

test('parseTime only accepts 24h HH:mm', () => {
  assert.deepEqual(parseTime('23:59'), { hours: 23, minutes: 59 });
  assert.equal(parseTime('24:00'), null);
  assert.equal(parseTime('9:00'), null);
});

test('ageOn is birthday-aware', () => {
  const dob = new Date(2000, 5, 15);
  assert.equal(ageOn(dob, new Date(2018, 5, 14)), 17);
  assert.equal(ageOn(dob, new Date(2018, 5, 15)), 18);
});

test('dateOfBirthSchema enforces the minimum age', () => {
  const today = new Date();
  const seventeen = new Date(today.getFullYear() - 17, today.getMonth(), today.getDate());
  const thirty = new Date(today.getFullYear() - 30, 0, 1);
  assert.equal(dateOfBirthSchema.safeParse(toLocalDateString(seventeen)).success, false);
  assert.equal(dateOfBirthSchema.safeParse(toLocalDateString(thirty)).success, true);
});

test('validatePlanStart rejects past and too-far-ahead starts', () => {
  const now = new Date(2026, 0, 10, 12, 0);
  assert.match(validatePlanStart(new Date(2026, 0, 10, 11, 0), now)!, /future/);
  assert.match(validatePlanStart(addDays(now, 400), now)!, /one year/);
  assert.equal(validatePlanStart(addDays(now, 3), now), null);
  assert.match(validatePlanStart(null, now)!, /valid/);
});

test('resolvePlanEnd rolls overnight ends and enforces 15 minutes', () => {
  const start = combineLocalDateTime('2026-03-01', '22:00')!;
  const overnight = resolvePlanEnd(start, '01:00');
  assert.equal(overnight.error, null);
  assert.equal(toLocalDateString(overnight.end!), '2026-03-02');
  assert.match(resolvePlanEnd(start, '22:10').error!, /15 minutes/);
  assert.deepEqual(resolvePlanEnd(start, ''), { end: null, error: null });
});

test('makeEditPlanSchema allows an unchanged past start and enforces the participant floor', () => {
  const valid = {
    title: 'Sunday morning hike',
    description: '',
    starts_at: new Date(Date.now() - 3600_000).toISOString(),
    ends_at: null,
    venue_name: 'Cubbon Park',
    city: 'Bengaluru',
    latitude: 12.97,
    longitude: 77.59,
    area: null,
    estimated_budget_minor: 0,
    max_participants: 6,
    min_participants: 2,
    joining_rules: null,
  };
  assert.equal(makeEditPlanSchema({ startChanged: false, currentParticipants: 6 }).safeParse(valid).success, true);
  assert.equal(makeEditPlanSchema({ startChanged: true }).safeParse(valid).success, false);
  const tooSmall = makeEditPlanSchema({ startChanged: false, currentParticipants: 7 }).safeParse(valid);
  assert.equal(tooSmall.success, false);
  const minOverMax = makeEditPlanSchema({ startChanged: false }).safeParse({ ...valid, min_participants: 8 });
  assert.equal(minOverMax.success, false);
});

test('parsePhotonResults filters other countries and normalises cities', () => {
  const json = {
    features: [
      { geometry: { coordinates: [78.4, 17.4] }, properties: { name: 'Hyderabad', type: 'city', osm_value: 'city', countrycode: 'IN', state: 'Telangana' } },
      { geometry: { coordinates: [67.0, 25.0] }, properties: { name: 'Hyderabad', type: 'city', osm_value: 'city', countrycode: 'PK', state: 'Sindh' } },
      { geometry: { coordinates: [77.5, 12.9] }, properties: { name: 'Cubbon Park', osm_key: 'leisure', countrycode: 'IN' } },
    ],
  };
  const cities = parsePhotonResults(json, 'city');
  assert.equal(cities.length, 1);
  assert.equal(cities[0].state, 'Telangana');
  assert.equal(parsePhotonResults(json, 'venue').length, 2);
  assert.equal(normalizeCityName('Chennai Metropolitan Area'), 'Chennai');
});
