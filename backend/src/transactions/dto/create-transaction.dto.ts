import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Currency, RateSource, TransactionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class CreateTransactionItemDto {
  @ApiProperty({ example: 'Harina PAN 1kg' })
  @IsString()
  name: string;

  @ApiPropertyOptional({ example: 2 })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  quantity?: number;

  @ApiProperty({ example: 1.5 })
  @IsNumber()
  @IsPositive()
  unitPrice: number;

  @ApiProperty({ example: 3.0 })
  @IsNumber()
  @IsPositive()
  totalPrice: number;
}

export class CreateTransactionDto {
  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({ example: 10 })
  @IsNumber()
  @IsPositive()
  originalAmount: number;

  @ApiProperty({ enum: Currency, example: Currency.USD })
  @IsEnum(Currency)
  originalCurrency: Currency;

  @ApiPropertyOptional({ example: '2026-12-28T14:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  transactionDate?: string;

  @ApiPropertyOptional({ example: 'Compra semanal en supermercado' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '008544756598', description: 'Número de referencia u operación bancaria' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ description: 'Tasa manual en Bs. por unidad si difiere de la BCV' })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  manualRate?: number;

  @ApiPropertyOptional({ enum: RateSource })
  @IsOptional()
  @IsEnum(RateSource)
  rateSource?: RateSource;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contactId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ type: [String], description: 'Lista de IDs de categorías asociadas al movimiento' })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional({
    example: 15.03,
    description: 'Comisión bancaria opcional en moneda original (crea gasto automático en Comisiones)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  feeAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  receiptId?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  createdViaAi?: boolean;

  @ApiPropertyOptional({ type: [CreateTransactionItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionItemDto)
  items?: CreateTransactionItemDto[];
}
