import { applyDecorators } from '@nestjs/common';
import { IsDate, MaxDate, MinDate, NotContains } from 'class-validator';

// Limits on client input that come from PostgreSQL, not from the shop. Without
// them these values reach a query and come back as a 500.

/** Text columns cannot hold the NUL character. */
export const HasNoNul = () => NotContains('\u0000');

/** A date in the years 1 to 9999. */
export const IsStorableDate = () =>
  applyDecorators(
    IsDate(),
    MinDate(new Date('0001-01-01T00:00:00Z')),
    MaxDate(new Date('9999-12-31T23:59:59Z')),
  );
