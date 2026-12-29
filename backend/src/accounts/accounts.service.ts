import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'asc' },
    });

    return accounts.map((acc) => ({
      ...acc,
      initialBalance: Number(acc.initialBalance),
    }));
  }

  async create(userId: string, dto: CreateAccountDto) {
    const cleanLast4 = dto.accountLast4?.replace(/\D/g, '').slice(-4) || null;
    const cleanBankCode = dto.bankCode?.replace(/\D/g, '').slice(0, 4) || null;

    const account = await this.prisma.account.create({
      data: {
        userId,
        name: dto.name.trim(),
        type: dto.type,
        currency: dto.currency,
        initialBalance: dto.initialBalance ?? 0,
        bankCode: cleanBankCode,
        bankName: dto.bankName?.trim() || null,
        accountLast4: cleanLast4,
      },
    });

    return {
      ...account,
      initialBalance: Number(account.initialBalance),
    };
  }

  async update(userId: string, id: string, dto: UpdateAccountDto) {
    const existing = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Cuenta no encontrada.');
    }

    const updated = await this.prisma.account.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.initialBalance !== undefined ? { initialBalance: dto.initialBalance } : {}),
        ...(dto.bankCode !== undefined
          ? { bankCode: dto.bankCode?.replace(/\D/g, '').slice(0, 4) || null }
          : {}),
        ...(dto.bankName !== undefined ? { bankName: dto.bankName?.trim() || null } : {}),
        ...(dto.accountLast4 !== undefined
          ? { accountLast4: dto.accountLast4?.replace(/\D/g, '').slice(-4) || null }
          : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    return {
      ...updated,
      initialBalance: Number(updated.initialBalance),
    };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.account.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      throw new NotFoundException('Cuenta no encontrada.');
    }

    const deletedTxs = await this.prisma.transaction.deleteMany({
      where: { userId, accountId: id },
    });

    await this.prisma.account.update({
      where: { id },
      data: { isActive: false },
    });

    return {
      deleted: true,
      id,
      deletedTransactionsCount: deletedTxs.count,
    };
  }
}
