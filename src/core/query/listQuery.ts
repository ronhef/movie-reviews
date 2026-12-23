import { isValidObjectId } from 'mongoose';
import { AppError } from '../errors/AppError';

export type FilterType = 'string' | 'number' | 'boolean' | 'objectId';

/** Declares, per resource, which query-string options the list endpoint accepts. */
export interface ListQueryConfig {
  /**
   * Exact-match filters, e.g. { genre: 'string', releaseYear: 'number' } -> ?genre=Drama&releaseYear=1999
   * A number field also gets an inclusive range: ?minReleaseYear=1990&maxReleaseYear=2000
   */
  filterable?: Record<string, FilterType>;
  /** Fields searched (case-insensitive, partial match) by ?search=... */
  searchable?: string[];
  /** Fields allowed in ?sort=field,-otherField (a leading "-" means descending). */
  sortable?: string[];
  /** Used when ?sort is absent. Same syntax as ?sort. */
  defaultSort?: string;
  defaultLimit?: number;
  maxLimit?: number;
}

export interface ListQuery {
  filter: Record<string, unknown>;
  sort: Record<string, 1 | -1>;
  page: number;
  limit: number;
}

type RawQuery = Record<string, unknown>;

/** Names of the range parameters for a number field: releaseYear -> minReleaseYear, maxReleaseYear */
export function rangeParams(field: string): { min: string; max: string } {
  const name = field.charAt(0).toUpperCase() + field.slice(1);
  return { min: `min${name}`, max: `max${name}` };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function single(raw: RawQuery, key: string): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (Array.isArray(value)) throw AppError.badRequest(`Query parameter "${key}" must appear once`);
  return String(value);
}

function positiveInt(raw: RawQuery, key: string, fallback: number): number {
  const value = single(raw, key);
  if (value === undefined) return fallback;
  const n = Number(value);
  // "Safe" also rejects numbers like 1e300, which MongoDB could not skip to
  if (!Number.isSafeInteger(n) || n < 1)
    throw AppError.badRequest(`"${key}" must be a positive integer`);
  return n;
}

function convert(key: string, type: FilterType, value: string): unknown {
  switch (type) {
    case 'number': {
      const n = Number(value);
      if (value.trim() === '' || Number.isNaN(n))
        throw AppError.badRequest(`"${key}" must be a number`);
      return n;
    }
    case 'boolean':
      if (value !== 'true' && value !== 'false') {
        throw AppError.badRequest(`"${key}" must be true or false`);
      }
      return value === 'true';
    case 'objectId':
      if (!isValidObjectId(value)) throw AppError.badRequest(`"${key}" must be a valid id`);
      return value;
    case 'string':
      // case-insensitive exact match (also matches an element inside array fields)
      return new RegExp(`^${escapeRegex(value)}$`, 'i');
  }
}

function parseRange(raw: RawQuery, field: string): { $gte?: number; $lte?: number } {
  const names = rangeParams(field);
  const bound = (key: string) => {
    const value = single(raw, key);
    return value === undefined ? undefined : (convert(key, 'number', value) as number);
  };
  const min = bound(names.min);
  const max = bound(names.max);
  if (min !== undefined && max !== undefined && min > max) {
    throw AppError.badRequest(`"${names.min}" must not be greater than "${names.max}"`);
  }
  return {
    ...(min !== undefined && { $gte: min }),
    ...(max !== undefined && { $lte: max }),
  };
}

function parseSort(spec: string, allowed: string[]): Record<string, 1 | -1> {
  const sort: Record<string, 1 | -1> = {};
  for (const part of spec
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)) {
    const desc = part.startsWith('-');
    const field = desc ? part.slice(1) : part;
    if (!allowed.includes(field)) {
      throw AppError.badRequest(
        `Cannot sort by "${field}". Allowed: ${allowed.join(', ') || 'none'}`,
      );
    }
    sort[field] = desc ? -1 : 1;
  }
  return sort;
}

/**
 * Turns a raw Express query object into a MongoDB filter, sort and pagination,
 * accepting only what the resource's config allows. Unknown parameters are ignored.
 */
export function parseListQuery(raw: RawQuery, config: ListQueryConfig = {}): ListQuery {
  // MongoDB refuses a regex that contains a null byte
  for (const [key, value] of Object.entries(raw)) {
    if (String(value).includes('\0')) throw AppError.badRequest(`"${key}" is invalid`);
  }

  const maxLimit = config.maxLimit ?? 100;
  const page = positiveInt(raw, 'page', 1);
  const limit = Math.min(positiveInt(raw, 'limit', config.defaultLimit ?? 20), maxLimit);

  const filter: Record<string, unknown> = {};
  for (const [key, type] of Object.entries(config.filterable ?? {})) {
    const range = type === 'number' ? parseRange(raw, key) : {};
    const hasRange = Object.keys(range).length > 0;
    const value = raw[key];
    if (value === undefined) {
      if (hasRange) filter[key] = range;
      continue;
    }
    const values = (Array.isArray(value) ? value : [value]).map((v) =>
      convert(key, type, String(v)),
    );
    if (hasRange) filter[key] = { $in: values, ...range };
    else filter[key] = values.length === 1 ? values[0] : { $in: values };
  }

  const search = single(raw, 'search')?.trim();
  if (search && config.searchable?.length) {
    const regex = new RegExp(escapeRegex(search), 'i');
    filter.$or = config.searchable.map((field) => ({ [field]: regex }));
  }

  // fields used by defaultSort are always sortable
  const defaultSortFields = (config.defaultSort ?? '')
    .split(',')
    .map((s) => s.trim().replace(/^-/, ''))
    .filter(Boolean);
  const sort = parseSort(single(raw, 'sort') ?? config.defaultSort ?? '', [
    ...(config.sortable ?? []),
    ...defaultSortFields,
  ]);

  return { filter, sort, page, limit };
}
