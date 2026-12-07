import { Module } from '@nestjs/common';
import { CheckoutController } from './checkout.controller.js';
import { CheckoutService } from './checkout.service.js';
import { PaymentProviderClient } from './payment-provider.client.js';

@Module({
  controllers: [CheckoutController],
  providers: [CheckoutService, PaymentProviderClient],
})
export class CheckoutModule {}
