import { ApiPropertyOptional, PartialType, OmitType } from '@nestjs/swagger';
import { CreateStockDto } from './create-stock.dto';

/**
 * Status is intentionally omitted — it is driven only by document generation
 * (PO, Dispatch, GRN, Putaway, Sales Invoice, Write-Off, Cancellation).
 */
export class UpdateStockDto extends PartialType(OmitType(CreateStockDto, ['status'] as const)) {
  @ApiPropertyOptional({ deprecated: true, description: 'Ignored — status is document-driven.' })
  status?: never;
}
