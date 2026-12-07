import { Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { ClockModule } from './clock/clock.module.js';
import { HealthController } from './health.controller.js';
import { OffersModule } from './offers/offers.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [ClockModule, PrismaModule, AuthModule, OffersModule],
  controllers: [HealthController],
})
export class AppModule {}
