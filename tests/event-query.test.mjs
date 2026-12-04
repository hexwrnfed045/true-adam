import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { defaultEventQuery, eventCities, eventDetailHref, eventQueryString, eventResultsHref, matchingEvents, parseEventQuery, safeEventReturnTo } from '../src/components/events/event-query.ts';
const today = '2026-11-23';

describe('event search URL state', () => {
  it('round trips filters, calendar view, and a manually chosen empty month', () => {
    const state = { ...defaultEventQuery(today), q: 'AFTER HOURS', city: 'Алматы', type: 'Показ', status: 'Открыт набор', period: 'all', from: '2026-11-01', to: '2026-12-31', sort: 'desc', view: 'calendar', month: '2027-02' };
    assert.deepEqual(parseEventQuery(new URLSearchParams(eventQueryString(state, today)), today), state);
  });
  it('rejects unsupported enums, impossible dates, and malformed months', () => {
    const state = parseEventQuery(new URLSearchParams('city=unknown&type=script&status=admin&period=unknown&sort=sideways&view=unknown&from=2026-02-30&to=not-a-date&month=2026-13'), today);
    assert.deepEqual(state, defaultEventQuery(today));
  });
  it('retains a valid reversed date range so the interface can explain the error', () => {
    const state = parseEventQuery(new URLSearchParams('from=2026-12-10&to=2026-11-01'), today);
    assert.equal(state.from, '2026-12-10');
    assert.equal(state.to, '2026-11-01');
  });
  it('limits search text and discards control characters', () => {
    const state = parseEventQuery(new URLSearchParams({ q: '\u0000hello\n' + 'a'.repeat(200) }), today);
    assert.equal(state.q.length, 120);
    assert.ok(!/[\u0000-\u001f]/.test(state.q));
  });
  it('encodes a safe return destination and rejects external or unrelated destinations', () => {
    const state = { ...defaultEventQuery(today), city: 'Алматы', view: 'calendar', month: '2026-12' };
    const destination = eventResultsHref(state, today);
    const detail = eventDetailHref('after-hours', destination);
    assert.equal(new URL(detail, 'https://runway.local').searchParams.get('returnTo'), destination);
    assert.equal(safeEventReturnTo(destination, today), destination);
    for (const value of ['https://evil.test/events', '//evil.test/events', '/admin', '/events/after-hours', '/events\\evil']) assert.equal(safeEventReturnTo(value, today), '/events/');
  });
  it('strips unknown return query fields rather than propagating arbitrary parameters', () => {
    const destination = safeEventReturnTo('/events/?city=Алматы&admin=true&view=calendar&month=2026-12', today);
    assert.ok(!destination.includes('admin'));
    assert.equal(parseEventQuery(new URL(destination, 'https://runway.local').searchParams, today).month, '2026-12');
  });
  it('preserves a new city in the back link only while it exists in the public catalog', () => {
    const catalog = [{ city: 'Алматы' }, { city: 'Шымкент' }, { city: 'Алматы' }];
    const cities = eventCities(catalog);
    assert.deepEqual(cities, ['Алматы', 'Шымкент']);
    const destination = eventResultsHref({ ...defaultEventQuery(today), city: 'Шымкент' }, today);
    assert.equal(safeEventReturnTo(destination, today, cities), destination);
    assert.equal(safeEventReturnTo(destination, today, ['Алматы']), '/events/');
  });
  it('preserves shooting filters and calendar month in a local detail return link', () => {
    const query = new URLSearchParams({ type: 'Кастинг', city: 'Алматы', period: 'upcoming', sort: 'deadline', view: 'calendar', month: '2026-12' });
    const state = parseEventQuery(query, today, undefined, 'shoots');
    assert.equal(state.type, 'Съёмка');
    assert.equal(state.period, 'upcoming');
    const destination = eventResultsHref(state, today, 'shoots');
    assert.equal(safeEventReturnTo(destination, today), destination);
    assert.equal(destination, '/shoots/?city=%D0%90%D0%BB%D0%BC%D0%B0%D1%82%D1%8B&period=upcoming&sort=deadline&view=calendar&month=2026-12');
  });
  it('sorts open projects by deadline before closed ones and can also sort by name', () => {
    const sample = {
      date: '2026-12-24', time: '12:00', city: 'Алматы', venue: 'Студия',
      organizer: 'Runway', requirements: [], status: 'Открыт набор',
      description: 'Съёмка портфолио', type: 'Съёмка',
    };
    const catalog = [
      { ...sample, id: 'latest', deadline: '2026-12-18', title: 'Альфа 11' },
      { ...sample, id: 'closed', deadline: '2026-11-18', title: 'Бета' },
      { ...sample, id: 'soon', deadline: '2026-12-04', title: 'Альфа 2' },
      { ...sample, id: 'show', type: 'Показ', deadline: '2026-11-23', title: 'Открытый показ' },
    ];
    const query = { ...defaultEventQuery(today, 'shoots'), q: 'алматы съемка' };
    assert.deepEqual(matchingEvents(catalog, { ...query, sort: 'deadline' }, today).map(event => event.id), ['soon', 'latest', 'closed']);
    assert.deepEqual(matchingEvents(catalog, { ...query, sort: 'name' }, today).map(event => event.id), ['soon', 'latest', 'closed']);
    assert.deepEqual(matchingEvents(catalog, { ...query, from: '2026-12-25', to: '2026-12-20' }, today), []);
  });
});
