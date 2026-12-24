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

  it.each([['0'], ['-1'], ['abc'], ['1.5'], ['1e300']])('rejects page=%s', (page) => {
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

  describe('ranges on number filters', () => {
    it('accepts either limit or both, inclusive', () => {
      expect(parseListQuery({ minYear: '1990' }, config).filter).toEqual({ year: { $gte: 1990 } });
      expect(parseListQuery({ maxYear: '2000' }, config).filter).toEqual({ year: { $lte: 2000 } });
      expect(parseListQuery({ minYear: '1990', maxYear: '2000' }, config).filter).toEqual({
        year: { $gte: 1990, $lte: 2000 },
      });
    });

    it('combines with an exact filter', () => {
      const { filter } = parseListQuery({ year: ['1985', '1999'], minYear: '1990' }, config);
      expect(filter).toEqual({ year: { $in: [1985, 1999], $gte: 1990 } });
    });

    it('rejects a non-number, a repeated limit and min above max', () => {
      expect(() => parseListQuery({ minYear: 'abc' }, config)).toThrow(
        '"minYear" must be a number',
      );
      expect(() => parseListQuery({ minYear: ['1', '2'] }, config)).toThrow('must appear once');
      expect(() => parseListQuery({ minYear: '2000', maxYear: '1990' }, config)).toThrow(
        '"minYear" must not be greater than "maxYear"',
      );
    });

    it('exists only for number filters', () => {
      expect(parseListQuery({ minGenre: 'a' }, config).filter).toEqual({});
    });
  });

  it('converts boolean filters', () => {
    const cfg = { filterable: { active: 'boolean' as const } };
    expect(parseListQuery({ active: 'true' }, cfg).filter).toEqual({ active: true });
    expect(parseListQuery({ active: 'false' }, cfg).filter).toEqual({ active: false });
    expect(() => parseListQuery({ active: 'yes' }, cfg)).toThrow('must be true or false');
  });

  it('checks objectId filters', () => {
    const cfg = { filterable: { user: 'objectId' as const } };
    const id = '665f1c2e8b3f4a0012345678';
    expect(parseListQuery({ user: id }, cfg).filter).toEqual({ user: id });
    expect(() => parseListQuery({ user: 'nope' }, cfg)).toThrow('must be a valid id');
  });

  it('turns a repeated parameter into $in', () => {
    const { filter } = parseListQuery({ year: ['1999', '2010'] }, config);
    expect(filter.year).toEqual({ $in: [1999, 2010] });
  });

  it('treats regex characters in a string filter as plain text', () => {
    expect((parseListQuery({ genre: '.*' }, config).filter.genre as RegExp).test('Drama')).toBe(
      false,
    );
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
