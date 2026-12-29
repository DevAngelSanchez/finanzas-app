import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountType, Currency } from '@prisma/client';
import { IsEnum, IsNumber, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateAccountDto {
  @ApiProperty({ example: 'Banesco Bs.' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ enum: AccountType, example: AccountType.BANK })
  @IsEnum(AccountType)
  type: AccountType;

  @ApiProperty({ enum: Currency, example: Currency.VES })
  @IsEnum(Currency)
  currency: Currency;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  initialBalance?: number;

  @ApiPropertyOptional({ example: '0102', description: 'Código bancario SUDEBAN (4 dígitos)' })
  @IsOptional()
  @IsString()
  bankCode?: string;

  @ApiPropertyOptional({ example: 'Banco de Venezuela' })
  @IsOptional()
  @IsString()
  bankName?: string;

  @ApiPropertyOptional({ example: '9385', description: 'Últimos 4 dígitos de la cuenta o tarjeta' })
  @IsOptional()
  @IsString()
  accountLast4?: string;
}
