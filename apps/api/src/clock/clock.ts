/**
 * The only source of business time in the API. Tests replace it with a fake one,
 * so expiry can be checked without waiting.
 */
export const CLOCK = Symbol('CLOCK');

export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}
