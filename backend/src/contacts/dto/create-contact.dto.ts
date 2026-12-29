import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ContactType } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateContactDto {
  @ApiProperty({ example: 'Farmatodo' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiPropertyOptional({ enum: ContactType, default: ContactType.PERSON })
  @IsOptional()
  @IsEnum(ContactType)
  type?: ContactType;

  @ApiPropertyOptional({ example: 'V-5184158', description: 'Cédula o RIF del contacto' })
  @IsOptional()
  @IsString()
  documentId?: string;

  @ApiPropertyOptional({ example: '+58 412-0000000' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'contacto@empresa.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'RIF J-00000000-0' })
  @IsOptional()
  @IsString()
  notes?: string;
}
