import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { MAX_ID } from '../../common/parse-id.pipe.js';
import { CATEGORIES, type Category } from '../../common/statuses.js';
import { HasNoNul, IsStorableDate } from '../../common/storable.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

/** The range's end is inclusive, so a bare date ends with its last millisecond. */
function endOfDateOnly({
  value,
  obj,
}: {
  value: unknown;
  obj: Record<string, unknown>;
}): unknown {
  const isDateOnly =
    typeof obj.opensTo === 'string' && DATE_ONLY.test(obj.opensTo);
  return isDateOnly && value instanceof Date && !Number.isNaN(value.getTime())
    ? new Date(value.getTime() + DAY_MS - 1)
    : value;
}

export class ListOffersQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @HasNoNul()
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  gameId?: number;

  @IsOptional()
  @IsIn(CATEGORIES)
  category?: Category;

  /** Opening date range, inclusive. */
  @IsOptional()
  @Type(() => Date)
  @IsStorableDate()
  opensFrom?: Date;

  /** A date with no time (2026-06-01) covers that whole day, in UTC. */
  @IsOptional()
  @Type(() => Date)
  @Transform(endOfDateOnly)
  @IsStorableDate()
  opensTo?: Date;

  /** Only drops that are open and still have units. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  liveOnly?: boolean;
}
