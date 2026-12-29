import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Currency, RateSource } from '@prisma/client';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsPositive } from 'class-validator';

export class CreateExchangeRateDto {
  @ApiProperty({ example: '2026-12-28' })
  @IsDateString()
  rateDate: string;

  @ApiProperty({ enum: Currency, example: Currency.USD })
  @IsEnum(Currency)
  baseCurrency: Currency;

  @ApiPropertyOptional({ enum: Currency, default: Currency.VES })
  @IsOptional()
  @IsEnum(Currency)
  targetCurrency?: Currency;

  @ApiProperty({ example: 52.45 })
  @IsNumber()
  @IsPositive()
  rate: number;

  @ApiPropertyOptional({ enum: RateSource, default: RateSource.MANUAL })
  @IsOptional()
  @IsEnum(RateSource)
  source?: RateSource;
}
