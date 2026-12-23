import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";

/**
 * Shared query params for every collection endpoint: documentation/api/pagination.md.
 * filter[field]=value params are read directly off the raw query object via
 * parseFilterQuery(req.query), not off this DTO's `filter` property, but `filter`
 * still has to be declared here so the global ValidationPipe's forbidNonWhitelisted
 * doesn't reject it as an unrecognized field; its keys are dynamic per endpoint and
 * can't be given individual DTO properties.
 *
 * Every endpoint accepts `sort`, `search` and `filter`, but most ignore them, so
 * they are left out of the spec here. An endpoint that reads one declares it with
 * `@ApiQuery`, which keeps the spec to options that do something.
 */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1, example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20, example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  per_page?: number = 20;

  @IsOptional()
  @IsString()
  sort?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsObject()
  filter?: Record<string, string>;
}

export function parseFilterQuery(
  rawQuery: Record<string, unknown>
): Record<string, string> {
  const { filter } = rawQuery;
  if (!filter || typeof filter !== "object") {
    return {};
  }

  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(
    filter as Record<string, unknown>
  )) {
    if (typeof value === "string") {
      result[key] = value;
    }
  }
  return result;
}

export const SORT_DIRECTION = { ASC: "ASC", DESC: "DESC" } as const;
export type SortDirection =
  (typeof SORT_DIRECTION)[keyof typeof SORT_DIRECTION];

export function parseSort(
  sort: string | undefined
): { field: string; direction: SortDirection } | null {
  if (!sort) {
    return null;
  }
  const direction: SortDirection = sort.startsWith("-")
    ? SORT_DIRECTION.DESC
    : SORT_DIRECTION.ASC;
  const field = sort.startsWith("-") ? sort.slice(1) : sort;
  return { field, direction };
}
