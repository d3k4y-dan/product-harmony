import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, Length } from 'class-validator';

export class RenewContractDto {
  /** Defaults to the day the current contract ends. */
  @ApiPropertyOptional({ example: '2027-01-01' })
  @IsOptional()
  @IsDateString({}, { message: 'New contract start must be a valid date' })
  new_start_date?: string;

  @ApiProperty({ example: '2029-01-01' })
  @IsDateString({}, { message: 'New contract end must be a valid date' })
  new_end_date!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}
