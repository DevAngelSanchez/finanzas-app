import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Currency, DebtDirection } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export enum InstallmentFrequency {
  WEEKLY = 'WEEKLY',
  BIWEEKLY = 'BIWEEKLY',
  MONTHLY = 'MONTHLY',
}

export class CustomInstallmentDto {
  @ApiProperty({ example: '2027-01-15' })
  @IsDateString()
  scheduledDate: string;

  @ApiProperty({ example: 50 })
  @IsNumber()
  @IsPositive()
  expectedAmount: number;
}

export class CreateDebtDto {
  @ApiProperty()
  @IsUUID()
  contactId: string;

  @ApiProperty({ enum: DebtDirection, example: DebtDirection.I_OWE })
  @IsEnum(DebtDirection)
  direction: DebtDirection;

  @ApiProperty({ example: 150 })
  @IsNumber()
  @IsPositive()
  principalAmount: number;

  @ApiPropertyOptional({ enum: Currency, default: Currency.USD })
  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency;

  @ApiProperty({ example: '2026-12-28' })
  @IsDateString()
  startDate: string;

  @ApiPropertyOptional({ example: '2027-03-28' })
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @ApiPropertyOptional({ example: 'Préstamo para compra de laptop' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowOverpayment?: boolean;

  @ApiPropertyOptional({ example: 3, minimum: 1, maximum: 60 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  installmentsCount?: number;

  @ApiPropertyOptional({ enum: InstallmentFrequency, default: InstallmentFrequency.MONTHLY })
  @IsOptional()
  @IsEnum(InstallmentFrequency)
  frequency?: InstallmentFrequency;

  @ApiPropertyOptional({ type: [CustomInstallmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CustomInstallmentDto)
  installments?: CustomInstallmentDto[];
}
