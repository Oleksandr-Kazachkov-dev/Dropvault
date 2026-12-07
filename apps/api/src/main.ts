import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { config } from './config.js';

// rawBody: the payment webhook verifies its signature over the exact bytes sent.
const app = await NestFactory.create(AppModule, { rawBody: true });
configureApp(app);
app.enableShutdownHooks();
await app.listen(config.port, '0.0.0.0');
