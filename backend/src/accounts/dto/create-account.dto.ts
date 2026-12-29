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
}
