import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CategoryType, Currency, Prisma, RateSource, TransactionType } from '@prisma/client';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';

export interface TransactionFilters {
  type?: TransactionType;
  categoryId?: string;
  contactId?: string;
  accountId?: string;
  currency?: Currency;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly exchangeRatesService: ExchangeRatesService,
  ) {}

  async create(userId: string, dto: CreateTransactionDto) {
    const txDate = this.normalizeTransactionDate(dto.transactionDate);
    const conversion = await this.resolveHistoricalConversion(
      dto.originalAmount,
      dto.originalCurrency,
      txDate,
      dto.manualRate,
      dto.rateSource,
    );

    const allCategoryIds = Array.from(
      new Set([
        ...(dto.categoryIds ?? []).filter(Boolean),
        ...(dto.categoryId ? [dto.categoryId] : []),
      ]),
    );
    const primaryCategoryId = allCategoryIds[0] ?? null;

    const created = await this.prisma.transaction.create({
      data: {
        userId,
        type: dto.type,
        originalAmount: dto.originalAmount,
        originalCurrency: dto.originalCurrency,
        exchangeRateUsed: conversion.exchangeRateUsed,
        rateSource: conversion.rateSource,
        amountUsd: conversion.amountUsd,
        amountVes: conversion.amountVes,
        transactionDate: txDate,
        description: dto.description?.trim() || null,
        reference: dto.reference?.trim() || null,
        accountId: dto.accountId || null,
        contactId: dto.contactId || null,
        categoryId: primaryCategoryId,
        ...(allCategoryIds.length > 0
          ? { categories: { connect: allCategoryIds.map((id) => ({ id })) } }
          : {}),
        receiptId: dto.receiptId || null,
        createdViaAi: dto.createdViaAi ?? false,
        ...(dto.items?.length
          ? {
              items: {
                create: dto.items.map((item) => ({
                  name: item.name.trim(),
                  quantity: item.quantity ?? 1,
                  unitPrice: item.unitPrice,
                  totalPrice: item.totalPrice,
                })),
              },
            }
          : {}),
      },
      include: {
        account: true,
        destinationAccount: true,
        contact: true,
        category: true,
        categories: true,
        items: true,
      },
    });

    const fee = this.round2(dto.feeAmount ?? 0);
    if (fee > 0 && dto.type === TransactionType.EXPENSE) {
      let feeCategory = await this.prisma.category.findFirst({
        where: {
          userId,
          type: CategoryType.EXPENSE,
          name: { equals: 'Comisiones', mode: 'insensitive' },
        },
      });

      if (!feeCategory) {
        feeCategory = await this.prisma.category.create({
          data: {
            userId,
            name: 'Comisiones',
            type: CategoryType.EXPENSE,
            color: '#64748b',
          },
        });
      }

      await this.create(userId, {
        type: TransactionType.EXPENSE,
        originalAmount: fee,
        originalCurrency: dto.originalCurrency,
        transactionDate: txDate.toISOString(),
        description: `Comisión bancaria — ${dto.description?.trim() || 'Movimiento'}`,
        reference: dto.reference?.trim() || undefined,
        manualRate: dto.manualRate,
        rateSource: dto.rateSource,
        accountId: dto.accountId,
        categoryId: feeCategory.id,
      });
    }

    return this.serializeTransaction(created);
  }

  async createTransfer(userId: string, dto: CreateTransferDto) {
    if (dto.fromAccountId === dto.toAccountId) {
      throw new BadRequestException('La cuenta origen y destino deben ser diferentes.');
    }

    const [fromAccount, toAccount] = await Promise.all([
      this.prisma.account.findFirst({
        where: { id: dto.fromAccountId, userId, isActive: true },
      }),
      this.prisma.account.findFirst({
        where: { id: dto.toAccountId, userId, isActive: true },
      }),
    ]);

    if (!fromAccount || !toAccount) {
      throw new NotFoundException('Una de las cuentas seleccionadas no existe o está inactiva.');
    }

    const txDate = this.normalizeTransactionDate(dto.transactionDate);
    const conversion = await this.resolveHistoricalConversion(
      dto.amount,
      fromAccount.currency,
      txDate,
    );

    let destinationAmount = dto.amount;
    if (fromAccount.currency !== toAccount.currency) {
      if (dto.destinationAmount && dto.destinationAmount > 0) {
        destinationAmount = this.round2(dto.destinationAmount);
      } else if (toAccount.currency === Currency.VES) {
        destinationAmount = conversion.amountVes;
      } else if (toAccount.currency === Currency.USD || toAccount.currency === Currency.USDT) {
        destinationAmount = conversion.amountUsd;
      } else {
        const eurRate = await this.exchangeRatesService.getRateForDate(
          Currency.EUR,
          txDate,
          RateSource.BCV_EUR,
        );
        destinationAmount = eurRate ? this.round2(conversion.amountVes / eurRate) : conversion.amountUsd;
      }
    }

    const defaultDesc =
      dto.description?.trim() || `Transferencia ${fromAccount.name} → ${toAccount.name}`;

    const transfer = await this.prisma.transaction.create({
      data: {
        userId,
        type: TransactionType.TRANSFER,
        originalAmount: dto.amount,
        originalCurrency: fromAccount.currency,
        destinationAccountId: toAccount.id,
        destinationAmount,
        destinationCurrency: toAccount.currency,
        exchangeRateUsed: conversion.exchangeRateUsed,
        rateSource: conversion.rateSource,
        amountUsd: conversion.amountUsd,
        amountVes: conversion.amountVes,
        transactionDate: txDate,
        description: defaultDesc,
        reference: dto.reference?.trim() || null,
        accountId: fromAccount.id,
      },
      include: {
        account: true,
        destinationAccount: true,
        contact: true,
        category: true,
        items: true,
      },
    });

    let feeTransaction: ReturnType<TransactionsService['serializeTransaction']> | null = null;
    const fee = this.round2(dto.feeAmount ?? 0);

    if (fee > 0) {
      let feeCategory = await this.prisma.category.findFirst({
        where: {
          userId,
          type: CategoryType.EXPENSE,
          name: { equals: 'Comisiones', mode: 'insensitive' },
        },
      });

      if (!feeCategory) {
        feeCategory = await this.prisma.category.create({
          data: {
            userId,
            name: 'Comisiones',
            type: CategoryType.EXPENSE,
            color: '#64748b',
          },
        });
      }

      feeTransaction = await this.create(userId, {
        type: TransactionType.EXPENSE,
        originalAmount: fee,
        originalCurrency: fromAccount.currency,
        transactionDate: txDate.toISOString(),
        description: `Comisión bancaria — ${fromAccount.name} → ${toAccount.name}`,
        reference: dto.reference?.trim() || undefined,
        accountId: fromAccount.id,
        categoryId: feeCategory.id,
      });
    }

    return {
      transfer: this.serializeTransaction(transfer),
      feeTransaction,
    };
  }

  async findAll(userId: string, filters: TransactionFilters = {}) {
    const page = Math.max(filters.page ?? 1, 1);
    const limit = Math.min(Math.max(filters.limit ?? 25, 1), 100);
    const search = filters.search?.trim();

    const andConditions: Prisma.TransactionWhereInput[] = [];
    if (filters.categoryId) {
      andConditions.push({
        OR: [
          { categoryId: filters.categoryId },
          { categories: { some: { id: filters.categoryId } } },
        ],
      });
    }
    if (filters.accountId) {
      andConditions.push({
        OR: [{ accountId: filters.accountId }, { destinationAccountId: filters.accountId }],
      });
    }
    if (search) {
      andConditions.push({
        OR: [
          { description: { contains: search, mode: 'insensitive' } },
          { reference: { contains: search, mode: 'insensitive' } },
          { contact: { name: { contains: search, mode: 'insensitive' } } },
          { category: { name: { contains: search, mode: 'insensitive' } } },
          { categories: { some: { name: { contains: search, mode: 'insensitive' } } } },
          { items: { some: { name: { contains: search, mode: 'insensitive' } } } },
        ],
      });
    }

    const where: Prisma.TransactionWhereInput = {
      userId,
      ...(filters.type ? { type: filters.type } : {}),
      ...(filters.contactId ? { contactId: filters.contactId } : {}),
      ...(filters.currency ? { originalCurrency: filters.currency } : {}),
      ...(filters.from || filters.to
        ? {
            transactionDate: {
              ...(filters.from ? { gte: new Date(`${filters.from.slice(0, 10)}T00:00:00.000Z`) } : {}),
              ...(filters.to ? { lte: new Date(`${filters.to.slice(0, 10)}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
      ...(andConditions.length > 0 ? { AND: andConditions } : {}),
    };

    const [rows, total, grouped, transferInGrouped, activeAccounts, latestRates] = await Promise.all([
      this.prisma.transaction.findMany({
        where,
        include: {
          account: true,
          destinationAccount: true,
          contact: true,
          category: true,
          categories: true,
          items: true,
        },
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.groupBy({
        by: ['type', 'originalCurrency'],
        where,
        _sum: {
          originalAmount: true,
          amountUsd: true,
          amountVes: true,
        },
      }),
      this.prisma.transaction.groupBy({
        by: ['destinationCurrency'],
        where: {
          ...where,
          type: TransactionType.TRANSFER,
          destinationCurrency: { not: null },
        },
        _sum: {
          destinationAmount: true,
        },
      }),
      this.prisma.account.findMany({
        where: {
          userId,
          isActive: true,
          ...(filters.accountId ? { id: filters.accountId } : {}),
        },
        select: {
          currency: true,
          initialBalance: true,
        },
      }),
      this.exchangeRatesService.getLatestRates(),
    ]);

    let totalIncomeUsd = 0;
    let totalExpenseUsd = 0;
    let totalIncomeVes = 0;
    let totalExpenseVes = 0;

    // Native currency holdings (VES stays fixed in Bs. when BCV changes; USD reflects live BCV conversion)
    let realVes = 0;
    let realUsd = 0;
    let realEur = 0;
    let hasNativeBreakdown = false;

    for (const bucket of grouped) {
      const usd = Number(bucket._sum.amountUsd ?? 0);
      const ves = Number(bucket._sum.amountVes ?? 0);
      const orig = Number(bucket._sum.originalAmount ?? 0);
      const curr = bucket.originalCurrency;

      if (bucket.type === TransactionType.INCOME) {
        totalIncomeUsd += usd;
        totalIncomeVes += ves;
      } else if (bucket.type === TransactionType.EXPENSE) {
        totalExpenseUsd += usd;
        totalExpenseVes += ves;
      }

      if (curr) {
        hasNativeBreakdown = true;
        const sign =
          bucket.type === TransactionType.INCOME
            ? 1
            : bucket.type === TransactionType.EXPENSE || bucket.type === TransactionType.TRANSFER
              ? -1
              : 0;
        if (sign !== 0) {
          if (curr === Currency.VES) realVes += sign * orig;
          else if (curr === Currency.EUR) realEur += sign * orig;
          else realUsd += sign * orig; // USD or USDT
        }
      }
    }

    for (const bucket of transferInGrouped ?? []) {
      const destCurr = bucket.destinationCurrency;
      const destAmt = Number(bucket._sum?.destinationAmount ?? 0);
      if (!destCurr || destAmt === 0) continue;
      hasNativeBreakdown = true;
      if (destCurr === Currency.VES) realVes += destAmt;
      else if (destCurr === Currency.EUR) realEur += destAmt;
      else realUsd += destAmt;
    }

    const bcvUsd = latestRates?.bcvUsd?.rate ?? 0;
    const bcvEur = latestRates?.bcvEur?.rate ?? 0;
    const usdtRef = latestRates?.usdtRef?.rate ?? bcvUsd;

    let initialBalanceUsd = 0;
    let initialBalanceVes = 0;

    for (const acc of activeAccounts) {
      const bal = Number(acc.initialBalance ?? 0);
      if (bal === 0) continue;

      if (acc.currency === Currency.USD) {
        realUsd += bal;
        initialBalanceUsd += bal;
        initialBalanceVes += bcvUsd > 0 ? bal * bcvUsd : 0;
      } else if (acc.currency === Currency.USDT) {
        realUsd += bal;
        initialBalanceUsd += bal;
        initialBalanceVes += usdtRef > 0 ? bal * usdtRef : 0;
      } else if (acc.currency === Currency.VES) {
        realVes += bal;
        initialBalanceVes += bal;
        initialBalanceUsd += bcvUsd > 0 ? bal / bcvUsd : 0;
      } else if (acc.currency === Currency.EUR) {
        realEur += bal;
        const vesVal = bcvEur > 0 ? bal * bcvEur : 0;
        initialBalanceVes += vesVal;
        initialBalanceUsd += bcvUsd > 0 && vesVal > 0 ? vesVal / bcvUsd : bal;
      }
    }

    const historicalNetUsd = this.round2(initialBalanceUsd + totalIncomeUsd - totalExpenseUsd);
    const historicalNetVes = this.round2(initialBalanceVes + totalIncomeVes - totalExpenseVes);

    // VES stays intact in native Bs.; USD reflects live realVes / bcvUsd
    const netVes = hasNativeBreakdown
      ? this.round2(
          realVes + (bcvUsd > 0 ? realUsd * bcvUsd : 0) + (bcvEur > 0 ? realEur * bcvEur : 0),
        )
      : historicalNetVes;

    const netUsd =
      hasNativeBreakdown && bcvUsd > 0
        ? this.round2(
            realUsd + realVes / bcvUsd + (bcvEur > 0 ? (realEur * bcvEur) / bcvUsd : realEur),
          )
        : historicalNetUsd;

    // Compare current netUsd against historical anchor (or previous BCV rate if available)
    const prevBcvUsd = latestRates?.previousBcvUsd?.rate ?? 0;
    const prevRateNetUsd =
      hasNativeBreakdown && prevBcvUsd > 0
        ? this.round2(
            realUsd +
              realVes / prevBcvUsd +
              (bcvEur > 0 ? (realEur * bcvEur) / prevBcvUsd : realEur),
          )
        : historicalNetUsd;

    const baselineUsd =
      Math.abs(netUsd - historicalNetUsd) >= 0.01 && historicalNetUsd !== 0
        ? historicalNetUsd
        : prevRateNetUsd;

    const netUsdChange = this.round2(netUsd - baselineUsd);
    const netUsdChangePercent =
      baselineUsd !== 0 && netUsdChange !== 0
        ? this.round2((netUsdChange / Math.abs(baselineUsd)) * 100)
        : 0;

    const sortedRows = [...rows].sort((a, b) => {
      const dayA = a.transactionDate.toISOString().slice(0, 10);
      const dayB = b.transactionDate.toISOString().slice(0, 10);
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      const createdA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const createdB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return createdB - createdA;
    });

    return {
      data: sortedRows.map((row) => this.serializeTransaction(row)),
      total,
      page,
      limit,
      summary: {
        initialBalanceUsd: this.round2(initialBalanceUsd),
        initialBalanceVes: this.round2(initialBalanceVes),
        totalIncomeUsd: this.round2(totalIncomeUsd),
        totalExpenseUsd: this.round2(totalExpenseUsd),
        netUsd,
        historicalNetUsd,
        netUsdChange,
        netUsdChangePercent,
        totalIncomeVes: this.round2(totalIncomeVes),
        totalExpenseVes: this.round2(totalExpenseVes),
        netVes,
        historicalNetVes,
        netVesChange: 0,
        netVesChangePercent: 0,
        currentBcvRate: bcvUsd,
        bcvChangePercent: latestRates?.bcvUsdChangePercent ?? 0,
      },
    };
  }

  async findOne(userId: string, id: string) {
    const tx = await this.prisma.transaction.findFirst({
      where: { id, userId },
      include: {
        account: true,
        destinationAccount: true,
        contact: true,
        category: true,
        categories: true,
        items: true,
        receipt: true,
      },
    });

    if (!tx) {
      throw new NotFoundException('Movimiento no encontrado.');
    }

    return this.serializeTransaction(tx);
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.transaction.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Movimiento no encontrado.');
    }

    await this.prisma.transaction.delete({ where: { id } });
    return { deleted: true, id };
  }

  async getAnalytics(userId: string, months = 6) {
    const count = Math.min(Math.max(months, 1), 24);
    const now = new Date();
    const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (count - 1), 1));

    const transactions = await this.prisma.transaction.findMany({
      where: {
        userId,
        transactionDate: { gte: startDate },
      },
      include: {
        category: true,
      },
      orderBy: { transactionDate: 'asc' },
    });

    const monthlyMap = new Map<string, { month: string; incomeUsd: number; expenseUsd: number }>();
    for (let i = 0; i < count; i++) {
      const d = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + i, 1));
      const key = d.toISOString().slice(0, 7);
      monthlyMap.set(key, { month: key, incomeUsd: 0, expenseUsd: 0 });
    }

    const categoryMap = new Map<
      string,
      { categoryId: string | null; name: string; color: string; totalUsd: number }
    >();
    let totalExpensesUsd = 0;

    for (const tx of transactions) {
      const monthKey = tx.transactionDate.toISOString().slice(0, 7);
      const bucket = monthlyMap.get(monthKey);
      const usd = Number(tx.amountUsd);

      if (bucket) {
        if (tx.type === TransactionType.INCOME) {
          bucket.incomeUsd += usd;
        } else if (tx.type === TransactionType.EXPENSE) {
          bucket.expenseUsd += usd;
        }
      }

      if (tx.type === TransactionType.EXPENSE) {
        totalExpensesUsd += usd;
        const catKey = tx.categoryId ?? 'uncategorized';
        const existing = categoryMap.get(catKey) ?? {
          categoryId: tx.categoryId,
          name: tx.category?.name ?? 'Sin categoría',
          color: tx.category?.color ?? '#78716c',
          totalUsd: 0,
        };
        existing.totalUsd += usd;
        categoryMap.set(catKey, existing);
      }
    }

    const monthlySeries = Array.from(monthlyMap.values()).map((item) => ({
      month: item.month,
      incomeUsd: this.round2(item.incomeUsd),
      expenseUsd: this.round2(item.expenseUsd),
      netUsd: this.round2(item.incomeUsd - item.expenseUsd),
    }));

    const expensesByCategory = Array.from(categoryMap.values())
      .map((cat) => ({
        ...cat,
        totalUsd: this.round2(cat.totalUsd),
        percentage:
          totalExpensesUsd > 0 ? Math.round((cat.totalUsd / totalExpensesUsd) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd);

    return {
      months: count,
      monthlySeries,
      expensesByCategory,
      totalExpensesUsd: this.round2(totalExpensesUsd),
    };
  }

  async resolveHistoricalConversion(
    amount: number,
    currency: Currency,
    date: Date,
    manualRate?: number,
    requestedSource?: RateSource,
  ): Promise<{
    exchangeRateUsed: number;
    rateSource: RateSource;
    amountUsd: number;
    amountVes: number;
  }> {
    if (currency === Currency.USD) {
      const rate =
        manualRate ??
        (await this.exchangeRatesService.getRateForDate(Currency.USD, date, RateSource.BCV_USD)) ??
        (await this.exchangeRatesService.getRateForDate(Currency.USD, date));

      if (!rate) {
        throw new BadRequestException(
          'No hay tasa BCV USD registrada para esa fecha. Sincroniza el BCV o indica una tasa manual.',
        );
      }

      return {
        exchangeRateUsed: rate,
        rateSource: manualRate ? RateSource.MANUAL : (requestedSource ?? RateSource.BCV_USD),
        amountUsd: this.round2(amount),
        amountVes: this.round2(amount * rate),
      };
    }

    if (currency === Currency.VES) {
      const rate =
        manualRate ??
        (await this.exchangeRatesService.getRateForDate(Currency.USD, date, RateSource.BCV_USD)) ??
        (await this.exchangeRatesService.getRateForDate(Currency.USD, date));

      if (!rate) {
        throw new BadRequestException(
          'No hay tasa BCV USD registrada para convertir bolívares. Sincroniza el BCV o indica una tasa manual.',
        );
      }

      return {
        exchangeRateUsed: rate,
        rateSource: manualRate ? RateSource.MANUAL : (requestedSource ?? RateSource.BCV_USD),
        amountUsd: this.round2(amount / rate),
        amountVes: this.round2(amount),
      };
    }

    if (currency === Currency.USDT) {
      const rate =
        manualRate ??
        (await this.exchangeRatesService.getRateForDate(Currency.USDT, date, RateSource.USDT_REF)) ??
        (await this.exchangeRatesService.getRateForDate(Currency.USD, date, RateSource.BCV_USD));

      if (!rate) {
        throw new BadRequestException(
          'No hay tasa de referencia para USDT/USD en esa fecha. Indica una tasa manual.',
        );
      }

      return {
        exchangeRateUsed: rate,
        rateSource: manualRate ? RateSource.MANUAL : (requestedSource ?? RateSource.USDT_REF),
        amountUsd: this.round2(amount),
        amountVes: this.round2(amount * rate),
      };
    }

    // EUR: convierte a VES con tasa BCV EUR y consolida a USD con BCV USD del mismo día
    const eurRate =
      manualRate ??
      (await this.exchangeRatesService.getRateForDate(Currency.EUR, date, RateSource.BCV_EUR)) ??
      (await this.exchangeRatesService.getRateForDate(Currency.EUR, date));

    if (!eurRate) {
      throw new BadRequestException(
        'No hay tasa BCV EUR registrada para esa fecha. Sincroniza el BCV o indica una tasa manual.',
      );
    }

    const usdRate =
      (await this.exchangeRatesService.getRateForDate(Currency.USD, date, RateSource.BCV_USD)) ??
      eurRate;

    const amountVes = this.round2(amount * eurRate);
    const amountUsd = this.round2(amountVes / usdRate);

    return {
      exchangeRateUsed: eurRate,
      rateSource: manualRate ? RateSource.MANUAL : (requestedSource ?? RateSource.BCV_EUR),
      amountUsd,
      amountVes,
    };
  }

  private normalizeTransactionDate(raw?: string): Date {
    const dateStr = raw?.trim()
      ? raw.trim().slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return new Date(`${dateStr}T12:00:00.000Z`);
    }
    const parsed = new Date(raw as string);
    return Number.isNaN(parsed.getTime())
      ? new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00.000Z`)
      : parsed;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private serializeTransaction<
    T extends {
      originalAmount: unknown;
      destinationAmount?: unknown;
      exchangeRateUsed: unknown;
      amountUsd: unknown;
      amountVes: unknown;
      items?: Array<{ quantity: unknown; unitPrice: unknown; totalPrice: unknown }>;
    },
  >(tx: T) {
    return {
      ...tx,
      originalAmount: Number(tx.originalAmount),
      ...(tx.destinationAmount !== undefined && tx.destinationAmount !== null
        ? { destinationAmount: Number(tx.destinationAmount) }
        : { destinationAmount: null }),
      exchangeRateUsed: Number(tx.exchangeRateUsed),
      amountUsd: Number(tx.amountUsd),
      amountVes: Number(tx.amountVes),
      ...(tx.items
        ? {
            items: tx.items.map((item) => ({
              ...item,
              quantity: Number(item.quantity),
              unitPrice: Number(item.unitPrice),
              totalPrice: Number(item.totalPrice),
            })),
          }
        : {}),
    };
  }
}
