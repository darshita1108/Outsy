import test from 'node:test';
import assert from 'node:assert/strict';
import { selectEffectiveLocation } from '../../src/store/authStore.ts';

const profile = { city: 'Pune', approx_lat: 18.52, approx_lng: 73.86 } as never;

test('selectEffectiveLocation prefers session coordinates', () => {
  const loc = selectEffectiveLocation({ location: { city: 'Pune', latitude: 18.5, longitude: 73.8 }, profile });
  assert.deepEqual(loc, { city: 'Pune', latitude: 18.5, longitude: 73.8 });
});

test('selectEffectiveLocation falls back to profile coordinates only for the same city', () => {
  assert.deepEqual(selectEffectiveLocation({ location: { city: null, latitude: null, longitude: null }, profile }), {
    city: 'Pune',
    latitude: 18.52,
    longitude: 73.86,
  });
  assert.deepEqual(selectEffectiveLocation({ location: { city: 'Mumbai', latitude: null, longitude: null }, profile }), {
    city: 'Mumbai',
    latitude: null,
    longitude: null,
  });
});
