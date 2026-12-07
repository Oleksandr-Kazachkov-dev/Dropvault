import { Module } from '@nestjs/common';
import { AdminModule } from './admin/admin.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CheckoutModule } from './checkout/checkout.module.js';
import { ClockModule } from './clock/clock.module.js';
import { HealthController } from './health.controller.js';
import { OffersModule } from './offers/offers.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { PurchasesModule } from './purchases/purchases.module.js';
import { ReservationsModule } from './reservations/reservations.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';

@Module({
  imports: [
    ClockModule,
    PrismaModule,
    AuthModule,
    OffersModule,
    ReservationsModule,
    CheckoutModule,
    WebhooksModule,
    PurchasesModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
