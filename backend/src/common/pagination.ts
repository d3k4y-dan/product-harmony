import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * One paging contract for the whole API.
 *
 * Every list endpoint answers with `{ items, total, page, limit }` so the
 * frontend can share a single pagination control.
 */
export interface PageResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export class PageQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: DEFAULT_PAGE_LIMIT, maximum: MAX_PAGE_LIMIT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_LIMIT)
  limit?: number = DEFAULT_PAGE_LIMIT;
}

/** Normalises whatever arrived on the query string into safe numbers. */
export function normalizePaging(page?: number | string, limit?: number | string) {
  const p = Math.max(1, Math.trunc(Number(page) || 1));
  const rawLimit = Math.trunc(Number(limit) || DEFAULT_PAGE_LIMIT);
  const l = Math.min(MAX_PAGE_LIMIT, Math.max(1, rawLimit));
  return { page: p, limit: l, skip: (p - 1) * l, take: l };
}

/** Slices an already-materialised array — used where the list is computed. */
export function paginateArray<T>(
  rows: T[],
  page?: number | string,
  limit?: number | string,
): PageResult<T> {
  const p = normalizePaging(page, limit);
  return {
    items: rows.slice(p.skip, p.skip + p.take),
    total: rows.length,
    page: p.page,
    limit: p.limit,
  };
}

/** Wraps a `[rows, total]` pair returned by TypeORM's findAndCount. */
export function pageResult<T>(
  rows: T[],
  total: number,
  page?: number | string,
  limit?: number | string,
): PageResult<T> {
  const p = normalizePaging(page, limit);
  return { items: rows, total, page: p.page, limit: p.limit };
}
