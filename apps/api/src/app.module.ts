import { Module } from '@nestjs/common';
import { ClockModule } from './clock/clock.module.js';
import { HealthController } from './health.controller.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [ClockModule, PrismaModule],
  controllers: [HealthController],
})
export class AppModule {}
