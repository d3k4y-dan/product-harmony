import { ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { CreateStockDto } from './create-stock.dto';
import { STOCK_STATUSES, StockStatus } from '../stock.entity';

export class UpdateStockDto extends PartialType(CreateStockDto) {
  @ApiPropertyOptional({ enum: STOCK_STATUSES })
  @IsOptional()
  @IsIn(STOCK_STATUSES)
  status?: StockStatus;
}
