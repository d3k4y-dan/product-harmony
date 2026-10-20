import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SalesHistoryService } from './sales-history.service';

@ApiTags('sales-history')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('sales')
export class SalesHistoryController {
  constructor(private readonly service: SalesHistoryService) {}

  @Get(':id/history')
  list(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listForOrder(id, page, limit);
  }
}
