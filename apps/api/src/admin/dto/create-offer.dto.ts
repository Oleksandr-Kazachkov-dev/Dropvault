import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { MAX_ID } from '../../common/parse-id.pipe.js';
import { CATEGORIES, type Category } from '../../common/statuses.js';
import { HasNoNul, IsStorableDate } from '../../common/storable.js';

export class CreateOfferDto {
  @IsInt()
  @Min(1)
  @Max(MAX_ID)
  gameId!: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 120)
  @HasNoNul()
  name!: string;

  @IsIn(CATEGORIES)
  category!: Category;

  @IsInt()
  @Min(1)
  @Max(1_000_000)
  priceCents!: number;

  @IsInt()
  @Min(1)
  @Max(100_000)
  stock!: number;

  @Type(() => Date)
  @IsStorableDate()
  opensAt!: Date;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  maxPerPlayer?: number | null;
}
