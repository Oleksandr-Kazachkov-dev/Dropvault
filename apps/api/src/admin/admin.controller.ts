import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { AdminGuard } from '../auth/admin.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import { AdminService, type AdminOrder } from './admin.service.js';
import { CreateOfferDto } from './dto/create-offer.dto.js';

@Controller('admin')
@UseGuards(SessionGuard, AdminGuard)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('orders')
  orders(): Promise<AdminOrder[]> {
    return this.admin.orders();
  }

  @Post('offers')
  createOffer(@Body() drop: CreateOfferDto): Promise<{ id: number }> {
    return this.admin.createOffer(drop);
  }
}
