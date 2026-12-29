import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'Carlos Pérez' })
  @IsString()
  @MinLength(2)
  name: string;

  @ApiProperty({ example: 'carlos@ejemplo.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MiClaveSegura123', minLength: 6 })
  @IsString()
  @MinLength(6)
  password: string;
}
