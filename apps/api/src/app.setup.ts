import {
  INestApplication,
  ValidationPipe,
  type NestApplicationOptions,
} from '@nestjs/common';
import cookieParser from 'cookie-parser';

/**
 * Creation options for the server and the tests alike. `rawBody`: the payment
 * webhook verifies its signature over the exact bytes sent.
 */
export const APP_OPTIONS: NestApplicationOptions = { rawBody: true };

/** Everything the server and the tests must configure the same way. */
export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
}
