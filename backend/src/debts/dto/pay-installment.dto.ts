import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Currency } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
} from 'class-validator';

export class PayInstallmentDto {
  @ApiProperty({ example: 16.7, description: 'Monto aplicado a la deuda en la moneda de la deuda' })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiPropertyOptional({
    enum: Currency,
    description: 'Moneda real en la que se recibió/realizó el pago (si difiere de la moneda de la deuda)',
  })
  @IsOptional()
  @IsEnum(Currency)
  paymentCurrency?: Currency;

  @ApiPropertyOptional({
    example: 918.5,
    description: 'Monto real recibido/pagado en paymentCurrency',
  })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  paymentAmount?: number;

  @ApiPropertyOptional({ example: '2026-12-30' })
  @IsOptional()
  @IsDateString()
  paymentDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @IsPositive()
  manualRate?: number;

  @ApiPropertyOptional({ example: '008544756598' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ example: 'Abono cuota 1 vía Pago Móvil' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'ID del comprobante/imagen adjunta' })
  @IsOptional()
  @IsUUID()
  receiptId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  createTransaction?: boolean;
}
