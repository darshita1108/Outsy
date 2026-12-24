import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLACE_CATEGORIES,
  buildPlacesUrl,
  isGenericPlaceName,
  mergePlaces,
  parsePlaces,
} from '../../src/lib/places.ts';
import { filterEventsByWhen, parseEventDate, type CityEvent } from '../../src/lib/events.ts';

const center = { latitude: 18.52, longitude: 73.85 };
const movies = PLACE_CATEGORIES.find((c) => c.key === 'movies')!;

const feature = (name: string, lon: number, lat: number, extra: Record<string, string | number> = {}) => ({
  geometry: { coordinates: [lon, lat] as [number, number] },
  properties: { name, osm_type: 'N', osm_id: Math.round(lon * lat * 1000), osm_key: 'amenity', osm_value: 'cinema', countrycode: 'IN', city: 'Pune', ...extra },
});

test('buildPlacesUrl restricts to the city box and repeats osm_tag', () => {
  const url = new URL(buildPlacesUrl('https://photon.example/', 'cinema', ['amenity:cinema', 'amenity:theatre'], center));
  assert.equal(url.pathname, '/api/');
  assert.deepEqual(url.searchParams.getAll('osm_tag'), ['amenity:cinema', 'amenity:theatre']);
  assert.equal(url.searchParams.get('bbox'), '73.5500,18.2200,74.1500,18.8200');
});

test('parsePlaces drops generic names, other countries and computes distance', () => {
  const json = {
    features: [
      feature('PVR Pavilion', 73.85, 18.53),
      feature('Cinema', 73.86, 18.52),
      feature('Park 2', 73.86, 18.52),
      feature('Foreign Cinema Hall', 73.86, 18.52, { countrycode: 'PK' }),
    ],
  };
  const out = parsePlaces(json, movies, center);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'PVR Pavilion');
  assert.equal(out[0].category, 'movies');
  assert.equal(out[0].distanceKm, 1.1);
});

test('parsePlaces without a category derives it from the OSM tag and skips unknown tags', () => {
  const json = {
    features: [
      feature('Blue Tokai', 73.85, 18.52, { osm_value: 'cafe' }),
      feature('Some Office', 73.85, 18.52, { osm_key: 'office', osm_value: 'company' }),
    ],
  };
  const out = parsePlaces(json, null, center);
  assert.deepEqual(out.map((p) => [p.name, p.category]), [['Blue Tokai', 'cafes']]);
});

test('mergePlaces removes same-name places within 150 m and sorts by distance', () => {
  const a = parsePlaces({ features: [feature('INOX', 73.9, 18.52)] }, movies, center);
  const b = parsePlaces({ features: [feature('inox', 73.9005, 18.5201, { osm_id: 999 }), feature('City Pride', 73.851, 18.52)] }, movies, center);
  const merged = mergePlaces([a, b]);
  assert.deepEqual(merged.map((p) => p.name), ['City Pride', 'INOX']);
});

test('isGenericPlaceName', () => {
  assert.equal(isGenericPlaceName('Garden'), true);
  assert.equal(isGenericPlaceName('cafe 3'), true);
  assert.equal(isGenericPlaceName('Lake'), true);
  assert.equal(isGenericPlaceName('INOX'), false);
  assert.equal(isGenericPlaceName('Pashan Lake'), false);
});

test('parseEventDate infers the year and rejects junk', () => {
  const now = new Date(2026, 11, 20); // 20 Dec 2026
  assert.deepEqual(parseEventDate('Dec 27', now), new Date(2026, 11, 27));
  assert.deepEqual(parseEventDate('Jan 3', now), new Date(2027, 0, 3));
  assert.equal(parseEventDate('Feb 31', now), null);
  assert.equal(parseEventDate('Tonight', now), null);
});

test('filterEventsByWhen handles today/tomorrow/weekend and unknown dates', () => {
  const now = new Date(2026, 11, 17, 15); // Thu 17 Dec 2026
  const ev = (id: string, startDateLabel: string): CityEvent => ({
    id, title: id, startDateLabel, when: '', venueName: '', address: '', description: '', thumbnail: null, link: null, tickets: [],
  });
  const events = [ev('thu', 'Dec 17'), ev('fri', 'Dec 18'), ev('sat', 'Dec 19'), ev('next-sat', 'Dec 26'), ev('x', '')];
  assert.deepEqual(filterEventsByWhen(events, 'today', now).map((e) => e.id), ['thu']);
  assert.deepEqual(filterEventsByWhen(events, 'tomorrow', now).map((e) => e.id), ['fri']);
  assert.deepEqual(filterEventsByWhen(events, 'weekend', now).map((e) => e.id), ['sat']);
  assert.equal(filterEventsByWhen(events, 'any', now).length, 5);
});
