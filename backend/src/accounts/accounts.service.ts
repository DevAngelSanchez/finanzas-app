import { Injectable, NotFoundException } from '@nestjs/common';
import { Currency, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    const [accounts, transactions] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.transaction.findMany({
        where: {
          userId,
          OR: [{ accountId: { not: null } }, { destinationAccountId: { not: null } }],
        },
        select: {
          type: true,
          accountId: true,
          destinationAccountId: true,
          originalAmount: true,
          originalCurrency: true,
          destinationAmount: true,
          amountUsd: true,
          amountVes: true,
        },
      }),
    ]);

    const balanceMap = new Map<string, number>();
    const currencyMap = new Map<string, Currency>();

    for (const acc of accounts) {
      balanceMap.set(acc.id, Number(acc.initialBalance));
      currencyMap.set(acc.id, acc.currency);
    }

    const toAccountCurrency = (
      tx: (typeof transactions)[number],
      accountCurrency: Currency,
    ): number => {
      if (tx.originalCurrency === accountCurrency) {
        return Number(tx.originalAmount);
      }
      if (accountCurrency === Currency.VES) return Number(tx.amountVes);
      return Number(tx.amountUsd);
    };

    for (const tx of transactions) {
      if (tx.accountId && balanceMap.has(tx.accountId)) {
        const accCurrency = currencyMap.get(tx.accountId)!;
        const delta = toAccountCurrency(tx, accCurrency);
        if (tx.type === TransactionType.INCOME) {
          balanceMap.set(tx.accountId, (balanceMap.get(tx.accountId) ?? 0) + delta);
        } else if (tx.type === TransactionType.EXPENSE || tx.type === TransactionType.TRANSFER) {
          balanceMap.set(tx.accountId, (balanceMap.get(tx.accountId) ?? 0) - delta);
        }
      }

      if (
        tx.type === TransactionType.TRANSFER &&
        tx.destinationAccountId &&
        balanceMap.has(tx.destinationAccountId)
      ) {
        const incoming =
          tx.destinationAmount !== null && tx.destinationAmount !== undefined
            ? Number(tx.destinationAmount)
            : Number(tx.originalAmount);
        balanceMap.set(
          tx.destinationAccountId,
          (balanceMap.get(tx.destinationAccountId) ?? 0) + incoming,
        );
      }
    }

    return accounts.map((acc) => ({
      ...acc,
      initialBalance: Number(acc.initialBalance),
      currentBalance: Math.round((balanceMap.get(acc.id) ?? Number(acc.initialBalance)) * 100) / 100,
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
