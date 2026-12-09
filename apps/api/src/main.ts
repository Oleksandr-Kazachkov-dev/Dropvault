import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { APP_OPTIONS, configureApp } from './app.setup.js';
import { config } from './config.js';

const app = await NestFactory.create(AppModule, APP_OPTIONS);
configureApp(app);
app.enableShutdownHooks();
await app.listen(config.port, '0.0.0.0');
