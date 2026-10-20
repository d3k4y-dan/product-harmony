import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StockHistoryService } from './stock-history.service';

@ApiTags('stock-history')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('stock')
export class StockHistoryController {
  constructor(private readonly service: StockHistoryService) {}

  @Get(':id/history')
  list(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.service.listForStock(id, page, limit);
  }
}
