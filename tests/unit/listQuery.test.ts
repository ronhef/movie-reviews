import { parseListQuery } from '../../src/core/query/listQuery';
import { AppError } from '../../src/core/errors/AppError';

describe('parseListQuery', () => {
  const config = {
    filterable: { genre: 'string' as const, year: 'number' as const },
    searchable: ['title', 'description'],
    sortable: ['title', 'year'],
    maxLimit: 50,
  };

  it('uses defaults when the query is empty', () => {
    expect(parseListQuery({}, config)).toEqual({ filter: {}, sort: {}, page: 1, limit: 20 });
  });

  it('parses page and limit, capping limit at maxLimit', () => {
    const q = parseListQuery({ page: '3', limit: '500' }, config);
    expect(q.page).toBe(3);
    expect(q.limit).toBe(50);
  });

  it.each([['0'], ['-1'], ['abc'], ['1.5']])('rejects page=%s', (page) => {
    expect(() => parseListQuery({ page }, config)).toThrow(AppError);
  });

  it('builds a case-insensitive exact match for string filters', () => {
    const { filter } = parseListQuery({ genre: 'drama' }, config);
    expect((filter.genre as RegExp).test('Drama')).toBe(true);
    expect((filter.genre as RegExp).test('Dramatic')).toBe(false);
  });

  it('converts number filters and rejects non-numbers', () => {
    expect(parseListQuery({ year: '1999' }, config).filter.year).toBe(1999);
    expect(() => parseListQuery({ year: 'abc' }, config)).toThrow('"year" must be a number');
  });

  it('turns a repeated parameter into $in', () => {
    const { filter } = parseListQuery({ year: ['1999', '2010'] }, config);
    expect(filter.year).toEqual({ $in: [1999, 2010] });
  });

  it('ignores parameters that are not declared', () => {
    expect(parseListQuery({ password: 'x', $where: '1' }, config).filter).toEqual({});
  });

  it('searches every searchable field and escapes regex characters', () => {
    const { filter } = parseListQuery({ search: 'a.b' }, config);
    const or = filter.$or as Record<string, RegExp>[];
    expect(or.map((c) => Object.keys(c)[0])).toEqual(['title', 'description']);
    expect(or[0].title.test('xa.bx')).toBe(true);
    expect(or[0].title.test('axb')).toBe(false);
  });

  it('parses multi-field sort with direction', () => {
    expect(parseListQuery({ sort: '-year,title' }, config).sort).toEqual({ year: -1, title: 1 });
  });

  it('rejects sorting by a field that is not sortable', () => {
    expect(() => parseListQuery({ sort: 'secret' }, config)).toThrow('Cannot sort by "secret"');
  });

  it('applies defaultSort', () => {
    expect(parseListQuery({}, { defaultSort: '-createdAt' }).sort).toEqual({ createdAt: -1 });
  });
});
