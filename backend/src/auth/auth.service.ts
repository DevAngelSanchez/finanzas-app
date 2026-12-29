import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccountType, CategoryType, Currency } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

export interface GoogleProfileInput {
  googleId: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existing) {
      throw new ConflictException('Ya existe una cuenta registrada con este correo.');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: normalizedEmail,
        name: dto.name.trim(),
        passwordHash,
      },
    });

    await this.seedUserDefaults(user.id);

    return this.buildAuthResponse(user);
  }

  async login(dto: LoginDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Credenciales inválidas.');
    }

    return this.buildAuthResponse(user);
  }

  async loginWithGoogle(profile: GoogleProfileInput) {
    const normalizedEmail = profile.email.trim().toLowerCase();

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: profile.googleId }, { email: normalizedEmail }],
      },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: normalizedEmail,
          googleId: profile.googleId,
          name: profile.name,
          avatarUrl: profile.avatarUrl,
        },
      });
      await this.seedUserDefaults(user.id);
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: profile.googleId,
          avatarUrl: user.avatarUrl || profile.avatarUrl,
        },
      });
    }

    return this.buildAuthResponse(user);
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        avatarUrl: true,
        displayCurrency: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Usuario no encontrado.');
    }

    return user;
  }

  getProvidersStatus() {
    const googleConfigured = Boolean(
      this.configService.get<string>('GOOGLE_CLIENT_ID') &&
        this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
    );

    return {
      emailPassword: true,
      google: googleConfigured,
    };
  }

  private buildAuthResponse(user: {
    id: string;
    email: string;
    name: string;
    avatarUrl: string | null;
    displayCurrency: Currency;
  }) {
    const payload = { sub: user.id, email: user.email };
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatarUrl: user.avatarUrl,
        displayCurrency: user.displayCurrency,
      },
    };
  }

  private async seedUserDefaults(userId: string) {
    await this.prisma.account.createMany({
      data: [
        { userId, name: 'Efectivo USD', type: AccountType.CASH, currency: Currency.USD },
        { userId, name: 'Banco / Pago Móvil Bs.', type: AccountType.BANK, currency: Currency.VES },
        { userId, name: 'Binance / USDT', type: AccountType.WALLET, currency: Currency.USDT },
      ],
    });

    await this.prisma.category.createMany({
      data: [
        { userId, name: 'Alimentación', type: CategoryType.EXPENSE, icon: 'utensils', color: '#f97316' },
        { userId, name: 'Transporte', type: CategoryType.EXPENSE, icon: 'car', color: '#3b82f6' },
        { userId, name: 'Servicios', type: CategoryType.EXPENSE, icon: 'zap', color: '#eab308' },
        { userId, name: 'Salud', type: CategoryType.EXPENSE, icon: 'heart-pulse', color: '#ef4444' },
        { userId, name: 'Hogar', type: CategoryType.EXPENSE, icon: 'home', color: '#8b5cf6' },
        { userId, name: 'Entretenimiento', type: CategoryType.EXPENSE, icon: 'sparkles', color: '#ec4899' },
        { userId, name: 'Otros Gastos', type: CategoryType.EXPENSE, icon: 'tag', color: '#64748b' },
        { userId, name: 'Salario', type: CategoryType.INCOME, icon: 'briefcase', color: '#10b981' },
        { userId, name: 'Freelance / Negocio', type: CategoryType.INCOME, icon: 'laptop', color: '#14b8a6' },
        { userId, name: 'Inversiones', type: CategoryType.INCOME, icon: 'trending-up', color: '#22c55e' },
        { userId, name: 'Otros Ingresos', type: CategoryType.INCOME, icon: 'plus-circle', color: '#06b6d4' },
      ],
      skipDuplicates: true,
    });
  }
}
