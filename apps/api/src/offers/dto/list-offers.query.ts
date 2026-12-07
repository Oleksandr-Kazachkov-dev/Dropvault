import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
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

export class ListOffersQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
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
  @IsDate()
  opensFrom?: Date;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  opensTo?: Date;

  /** Only drops that are open and still have units. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  liveOnly?: boolean;
}
