import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Currency } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    account: { createMany: jest.Mock };
    category: { createMany: jest.Mock };
  };
  let jwtService: { sign: jest.Mock };
  let configService: { get: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      account: { createMany: jest.fn().mockResolvedValue({ count: 3 }) },
      category: { createMany: jest.fn().mockResolvedValue({ count: 11 }) },
    };
    jwtService = { sign: jest.fn().mockReturnValue('mock-jwt-token') };
    configService = { get: jest.fn() };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
    );
  });

  it('registers a new user, seeds default accounts/categories, and returns JWT', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      name: 'Ana',
      avatarUrl: null,
      displayCurrency: Currency.USD,
    });

    const result = await service.register({
      name: 'Ana',
      email: 'ANA@ejemplo.com',
      password: 'Password123',
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'ana@ejemplo.com',
          name: 'Ana',
        }),
      }),
    );
    expect(prisma.account.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.category.createMany).toHaveBeenCalledTimes(1);
    expect(result.accessToken).toBe('mock-jwt-token');
    expect(result.user.email).toBe('ana@ejemplo.com');
  });

  it('throws ConflictException when registering an existing email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

    await expect(
      service.register({ name: 'Ana', email: 'ana@ejemplo.com', password: 'Password123' }),
    ).rejects.toThrow(ConflictException);
  });

  it('logs in a user with valid credentials', async () => {
    const hash = await bcrypt.hash('Password123', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      name: 'Ana',
      passwordHash: hash,
      avatarUrl: null,
      displayCurrency: Currency.USD,
    });

    const result = await service.login({
      email: 'ana@ejemplo.com',
      password: 'Password123',
    });

    expect(result.accessToken).toBe('mock-jwt-token');
    expect(result.user.id).toBe('user-1');
  });

  it('throws UnauthorizedException on wrong password', async () => {
    const hash = await bcrypt.hash('CorrectPassword', 4);
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'ana@ejemplo.com',
      passwordHash: hash,
    });

    await expect(
      service.login({ email: 'ana@ejemplo.com', password: 'WrongPassword' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('reports Google OAuth as enabled only when both client id and secret are configured', () => {
    configService.get.mockImplementation((key: string) =>
      key === 'GOOGLE_CLIENT_ID' ? 'id-123' : key === 'GOOGLE_CLIENT_SECRET' ? 'sec-123' : '',
    );
    expect(service.getProvidersStatus()).toEqual({ emailPassword: true, google: true });

    configService.get.mockReturnValue('');
    expect(service.getProvidersStatus()).toEqual({ emailPassword: true, google: false });
  });
});
