import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'carlos@ejemplo.com' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'MiClaveSegura123' })
  @IsString()
  @MinLength(6)
  password: string;
}
