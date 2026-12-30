import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContactType, Currency, RateSource, TransactionType } from '@prisma/client';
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
import { CreateTransactionItemDto } from '../../transactions/dto/create-transaction.dto';

export class ConfirmReceiptDto {
  @ApiProperty({ enum: TransactionType, example: TransactionType.EXPENSE })
  @IsEnum(TransactionType)
  type: TransactionType;

  @ApiProperty({ example: 14.5 })
  @IsNumber()
  @IsPositive()
  originalAmount: number;

  @ApiProperty({ enum: Currency, example: Currency.USD })
  @IsEnum(Currency)
  originalCurrency: Currency;

  @ApiPropertyOptional({ example: '2026-12-28T12:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  transactionDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '008544756598' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional()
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
  categoryId?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  categoryIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  contactId?: string;

  @ApiPropertyOptional({ description: 'Nombre del comercio/contacto si se desea crear automáticamente' })
  @IsOptional()
  @IsString()
  newContactName?: string;

  @ApiPropertyOptional({ enum: ContactType, default: ContactType.COMPANY })
  @IsOptional()
  @IsEnum(ContactType)
  newContactType?: ContactType;

  @ApiPropertyOptional({ example: '04123515211' })
  @IsOptional()
  @IsString()
  newContactPhone?: string;

  @ApiPropertyOptional({ example: '5184158' })
  @IsOptional()
  @IsString()
  newContactDocumentId?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  createContactIfMissing?: boolean;

  @ApiPropertyOptional({
    example: 15.03,
    description: 'Comisión bancaria en la moneda original (se registra como gasto en categoría Comisiones)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  feeAmount?: number;

  @ApiPropertyOptional({ type: [CreateTransactionItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionItemDto)
  items?: CreateTransactionItemDto[];
}
