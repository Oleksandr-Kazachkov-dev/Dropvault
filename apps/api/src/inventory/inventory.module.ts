import { Module } from '@nestjs/common';
import { ExpirySweeper } from './expiry.sweeper.js';
import { InventoryService } from './inventory.service.js';

@Module({
  providers: [InventoryService, ExpirySweeper],
  exports: [InventoryService],
})
export class InventoryModule {}
