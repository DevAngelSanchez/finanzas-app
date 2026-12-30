import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'carlos@ejemplo.com' })
  @IsEmail({}, { message: 'Ingresa un correo electrónico válido.' })
  email: string;

  @ApiProperty({ example: 'MiClaveSegura123' })
  @IsString({ message: 'Ingresa tu contraseña.' })
  @IsNotEmpty({ message: 'Ingresa tu contraseña.' })
  password: string;
}
