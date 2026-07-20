import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateProductDto {
  @ApiProperty({ example: 'Organic almond flour 1kg pack' })
  @IsString()
  description!: string;

  @ApiProperty({ example: 12.5, description: 'DECIMAL(10,3)' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(9999999.999)
  baseQty!: number;

  @ApiProperty({ example: 1.25, description: 'DECIMAL(10,3)' })
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(9999999.999)
  weight!: number;

  @ApiProperty({ example: 8.5, description: 'DECIMAL(10,2)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999999.99)
  buyingPrice!: number;

  @ApiProperty({ example: 12.99, description: 'DECIMAL(10,2)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999999.99)
  sellingPrice!: number;

  @ApiProperty({ example: 'SKU-000123', maxLength: 255 })
  @IsString()
  @MaxLength(255)
  productCode!: string;

  @ApiPropertyOptional({ example: '0123456789012' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  product_barcode?: string;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsUUID()
  department_id?: string;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsUUID()
  base_uom_id?: string;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsUUID()
  weight_uom_id?: string;

  @ApiPropertyOptional({ example: null })
  @IsOptional()
  @IsUUID()
  currency_id?: string;
}
