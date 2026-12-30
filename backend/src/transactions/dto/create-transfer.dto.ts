import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsNumber, IsOptional, IsPositive, IsString, IsUUID, Min } from 'class-validator';

export class CreateTransferDto {
  @ApiProperty({ description: 'Cuenta origen de donde sale el dinero' })
  @IsUUID()
  fromAccountId: string;

  @ApiProperty({ description: 'Cuenta destino donde entra el dinero' })
  @IsUUID()
  toAccountId: string;

  @ApiProperty({ example: 29000, description: 'Monto que sale en la moneda de la cuenta origen' })
  @IsNumber()
  @IsPositive()
  amount: number;

  @ApiPropertyOptional({
    example: 5200,
    description: 'Monto recibido en la moneda de la cuenta destino (cuando las monedas son distintas)',
  })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  destinationAmount?: number;

  @ApiPropertyOptional({
    example: 87,
    description: 'Comisión bancaria en la moneda de la cuenta origen (se registra como gasto automático)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  feeAmount?: number;

  @ApiPropertyOptional({ example: '2026-12-30T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  transactionDate?: string;

  @ApiPropertyOptional({ example: 'Pago móvil Banesco → BDV' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '008544756598' })
  @IsOptional()
  @IsString()
  reference?: string;
}
