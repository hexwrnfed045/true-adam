import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { models } from '../src/data/models.ts';
import { filterModels, modelFilterOptions, modelQueryParams, readModelQuery, safeModelReturnTo } from '../src/components/models/model-query.ts';

const options = modelFilterOptions(models);
const query = (params, home = false) => readModelQuery(new URLSearchParams(params), options, home);

describe('model catalog filters', () => {
  it('combines search across several fields with height, city, specialty and favorites', () => {
    const filters = query({ q: 'аЛМаТы Подиум', minHeight: '176', maxHeight: '188', city: 'Алматы', specialty: 'Runway', saved: '1', sort: 'height-asc' });
    assert.deepEqual(filterModels(models, filters, ['arman-kim', 'aya-nur', 'daniel-lee']).results.map(({ id }) => id), ['aya-nur', 'arman-kim']);
    assert.deepEqual(filterModels(models, filters, ['aya-nur']).results.map(({ id }) => id), ['aya-nur']);
  });

  it('retains old sort links and supports reversing the results', () => {
    const ids = (sort) => filterModels(models, query({ sort }), []).results.map(({ id }) => id);
    assert.deepEqual(ids('height-asc'), ids('height').reverse());
    assert.deepEqual(ids('name-desc'), ids('name').reverse());
  });

  it('rejects malformed heights and reports a reversed range', () => {
    assert.equal(query({ minHeight: '1e2', maxHeight: '-190', sort: 'unknown' }).sort, 'featured');
    assert.equal(query({ minHeight: '1e2', maxHeight: '-190' }).minHeight, '');
    assert.equal(query({ minHeight: '1e2', maxHeight: '-190' }).maxHeight, '');
    assert.deepEqual(filterModels(models, query({ minHeight: '190', maxHeight: '170' }), []), { results: [], invalidRange: true });
  });

  it('round trips filters safely when opening a portfolio', () => {
    const filters = query({ q: 'Ая', city: 'Алматы', specialty: 'Runway', minHeight: '175', maxHeight: '178', saved: '1', sort: 'name-desc' });
    const encoded = modelQueryParams(filters);
    assert.deepEqual(readModelQuery(encoded, options), filters);
    assert.equal(safeModelReturnTo(`/models?${encoded}&unknown=true`, options), `/models?${encoded}`);
    assert.equal(safeModelReturnTo('/?talent_q=aya&minHeight=180#talent', options), '/?talent_q=aya#talent');
    for (const invalid of ['https://example.test/models', '//example.test/models', '/admin']) {
      assert.equal(safeModelReturnTo(invalid, options), '/models');
    }
  });
});
