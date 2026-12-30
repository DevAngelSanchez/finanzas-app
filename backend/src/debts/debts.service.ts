import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  Currency,
  DebtDirection,
  DebtStatus,
  InstallmentStatus,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { CreateDebtDto, InstallmentFrequency } from './dto/create-debt.dto';
import { PayInstallmentDto } from './dto/pay-installment.dto';
import { UpdateDebtDto } from './dto/update-debt.dto';

@Injectable()
export class DebtsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionsService: TransactionsService,
  ) {}

  async create(userId: string, dto: CreateDebtDto) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: dto.contactId, userId },
    });
    if (!contact) {
      throw new NotFoundException('Contacto no encontrado.');
    }

    const currency = dto.currency ?? Currency.USD;
    const startDate = new Date(`${dto.startDate.slice(0, 10)}T00:00:00.000Z`);
    const dueDate = dto.dueDate ? new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`) : null;

    let amountUsdSnapshot = dto.principalAmount;
    try {
      const conv = await this.transactionsService.resolveHistoricalConversion(
        dto.principalAmount,
        currency,
        startDate,
      );
      amountUsdSnapshot = conv.amountUsd;
    } catch {
      amountUsdSnapshot = currency === Currency.USD || currency === Currency.USDT ? dto.principalAmount : 0;
    }

    const installmentsData = this.buildInstallmentsSchedule(
      dto.principalAmount,
      startDate,
      dueDate,
      dto.installmentsCount ?? 1,
      dto.frequency ?? InstallmentFrequency.MONTHLY,
      dto.installments,
    );

    const finalDueDate =
      dueDate ?? installmentsData[installmentsData.length - 1]?.scheduledDate ?? startDate;

    const created = await this.prisma.debtLoan.create({
      data: {
        userId,
        contactId: dto.contactId,
        direction: dto.direction,
        principalAmount: dto.principalAmount,
        currency,
        amountUsdSnapshot,
        status: DebtStatus.ACTIVE,
        startDate,
        dueDate: finalDueDate,
        allowOverpayment: dto.allowOverpayment ?? false,
        notes: dto.notes?.trim() || null,
        installments: {
          create: installmentsData,
        },
      },
      include: {
        contact: true,
        installments: {
          orderBy: { scheduledDate: 'asc' },
        },
      },
    });

    return this.serializeDebt(created);
  }

  async findAll(userId: string, filters?: { direction?: DebtDirection; status?: DebtStatus }) {
    const rows = await this.prisma.debtLoan.findMany({
      where: {
        userId,
        ...(filters?.direction ? { direction: filters.direction } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
      },
      include: {
        contact: true,
        installments: {
          orderBy: { scheduledDate: 'asc' },
        },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const data = rows.map((row) => this.serializeDebt(row, todayStr));

    let totalIOweUsd = 0;
    let totalOwedToMeUsd = 0;
    let overdueCount = 0;
    let upcomingCount = 0;

    for (const debt of data) {
      if (debt.status !== DebtStatus.PAID && debt.status !== DebtStatus.CANCELLED) {
        const remainingRatio =
          debt.principalAmount > 0 ? debt.remainingAmount / debt.principalAmount : 0;
        const remainingUsd = this.round2(debt.amountUsdSnapshot * remainingRatio);

        if (debt.direction === DebtDirection.I_OWE) {
          totalIOweUsd += remainingUsd;
        } else {
          totalOwedToMeUsd += remainingUsd;
        }

        for (const inst of debt.installments) {
          if (inst.status === InstallmentStatus.OVERDUE) {
            overdueCount += 1;
          } else if (inst.status === InstallmentStatus.PENDING || inst.status === InstallmentStatus.PARTIAL) {
            upcomingCount += 1;
          }
        }
      }
    }

    return {
      data,
      summary: {
        totalIOweUsd: this.round2(totalIOweUsd),
        totalOwedToMeUsd: this.round2(totalOwedToMeUsd),
        overdueCount,
        upcomingCount,
      },
    };
  }

  async getSchedule(userId: string) {
    const installments = await this.prisma.debtInstallment.findMany({
      where: {
        status: { in: [InstallmentStatus.PENDING, InstallmentStatus.PARTIAL, InstallmentStatus.OVERDUE] },
        debtLoan: {
          userId,
          status: { in: [DebtStatus.ACTIVE, DebtStatus.OVERDUE] },
        },
      },
      include: {
        debtLoan: {
          include: {
            contact: true,
            installments: {
              select: { expectedAmount: true, paidAmount: true },
            },
          },
        },
      },
      orderBy: { scheduledDate: 'asc' },
      take: 50,
    });

    const todayStr = new Date().toISOString().slice(0, 10);

    return installments.map((inst) => {
      const scheduledDate = inst.scheduledDate.toISOString().slice(0, 10);
      const expectedAmount = Number(inst.expectedAmount);
      const paidAmount = Number(inst.paidAmount);
      const remainingAmount = this.round2(Math.max(expectedAmount - paidAmount, 0));
      const isOverdue = scheduledDate < todayStr && remainingAmount > 0;
      const debtRemainingAmount = this.round2(
        Math.max(
          (inst.debtLoan.installments ?? []).reduce(
            (acc, row) => acc + Math.max(Number(row.expectedAmount) - Number(row.paidAmount), 0),
            0,
          ),
          0,
        ),
      );

      return {
        id: inst.id,
        debtLoanId: inst.debtLoanId,
        scheduledDate,
        expectedAmount,
        paidAmount,
        remainingAmount,
        debtRemainingAmount,
        allowOverpayment: Boolean(inst.debtLoan.allowOverpayment),
        status: isOverdue ? InstallmentStatus.OVERDUE : inst.status,
        currency: inst.debtLoan.currency,
        direction: inst.debtLoan.direction,
        contact: inst.debtLoan.contact,
        notes: inst.debtLoan.notes,
      };
    });
  }

  async update(userId: string, id: string, dto: UpdateDebtDto) {
    const existing = await this.prisma.debtLoan.findFirst({
      where: { id, userId },
      include: {
        contact: true,
        installments: { orderBy: { scheduledDate: 'asc' } },
      },
    });

    if (!existing) {
      throw new NotFoundException('Préstamo o deuda no encontrado.');
    }

    if (dto.contactId && dto.contactId !== existing.contactId) {
      const contact = await this.prisma.contact.findFirst({
        where: { id: dto.contactId, userId },
      });
      if (!contact) {
        throw new NotFoundException('Contacto no encontrado.');
      }
    }

    const nextCurrency = dto.currency ?? existing.currency;
    const oldPrincipal = Number(existing.principalAmount);

    // Build proposed installment schedule (dates + expectedAmounts)
    const proposedInstallments = existing.installments.map((inst) => {
      const patch = dto.installments?.find((p) => p.id === inst.id);
      const nextExpected =
        patch?.expectedAmount !== undefined
          ? this.round2(patch.expectedAmount)
          : Number(inst.expectedAmount);
      const nextDate = patch?.scheduledDate
        ? new Date(`${patch.scheduledDate.slice(0, 10)}T00:00:00.000Z`)
        : inst.scheduledDate;

      return {
        id: inst.id,
        scheduledDate: nextDate,
        expectedAmount: nextExpected,
        oldExpected: Number(inst.expectedAmount),
        oldPaid: Number(inst.paidAmount),
        transactionId: inst.transactionId,
      };
    });

    const nextPrincipal = this.round2(
      proposedInstallments.reduce((sum, inst) => sum + inst.expectedAmount, 0),
    );

    // If currency changed, scale already-paid amounts proportionally to the new currency
    const currencyScale =
      nextCurrency !== existing.currency && oldPrincipal > 0 && nextPrincipal > 0
        ? nextPrincipal / oldPrincipal
        : 1;

    let totalPaid = this.round2(
      proposedInstallments.reduce(
        (sum, inst) => sum + this.round2(inst.oldPaid * currencyScale),
        0,
      ),
    );

    if (nextPrincipal + 0.01 < totalPaid) {
      throw new BadRequestException(
        'El monto total de la deuda no puede ser menor al monto ya pagado/cobrado.',
      );
    }

    // Reconcile paid amounts across installments (handles edits when paid installments exist
    // and also fixes any prior overpayments where paidAmount exceeded expectedAmount)
    const sortedForReconcile = [...proposedInstallments].sort(
      (a, b) => a.scheduledDate.getTime() - b.scheduledDate.getTime(),
    );

    const hasOverpaidInstallment = proposedInstallments.some(
      (inst) => this.round2(inst.oldPaid * currencyScale) > inst.expectedAmount + 0.001,
    );

    const finalInstallments = new Map<
      string,
      { scheduledDate: Date; expectedAmount: number; paidAmount: number; status: InstallmentStatus }
    >();

    if (hasOverpaidInstallment || nextCurrency !== existing.currency) {
      // Waterfall totalPaid cleanly across sorted installments
      let pool = totalPaid;
      for (const inst of sortedForReconcile) {
        const applied = this.round2(Math.min(pool, inst.expectedAmount));
        pool = this.round2(pool - applied);
        const status =
          applied >= inst.expectedAmount
            ? InstallmentStatus.PAID
            : applied > 0
              ? InstallmentStatus.PARTIAL
              : InstallmentStatus.PENDING;
        finalInstallments.set(inst.id, {
          scheduledDate: inst.scheduledDate,
          expectedAmount: inst.expectedAmount,
          paidAmount: applied,
          status,
        });
      }
    } else {
      // Keep individual installment paidAmounts, ensuring none exceed nextExpected
      let excessPool = 0;
      const preliminary = sortedForReconcile.map((inst) => {
        const scaledPaid = this.round2(inst.oldPaid * currencyScale);
        if (scaledPaid > inst.expectedAmount) {
          excessPool = this.round2(excessPool + (scaledPaid - inst.expectedAmount));
          return { ...inst, paidAmount: inst.expectedAmount };
        }
        return { ...inst, paidAmount: scaledPaid };
      });

      for (const inst of preliminary) {
        let paid = inst.paidAmount;
        if (excessPool > 0 && paid < inst.expectedAmount) {
          const room = this.round2(inst.expectedAmount - paid);
          const applied = this.round2(Math.min(excessPool, room));
          paid = this.round2(paid + applied);
          excessPool = this.round2(excessPool - applied);
        }
        const status =
          paid >= inst.expectedAmount
            ? InstallmentStatus.PAID
            : paid > 0
              ? InstallmentStatus.PARTIAL
              : InstallmentStatus.PENDING;
        finalInstallments.set(inst.id, {
          scheduledDate: inst.scheduledDate,
          expectedAmount: inst.expectedAmount,
          paidAmount: paid,
          status,
        });
      }
    }

    for (const [instId, data] of finalInstallments.entries()) {
      await this.prisma.debtInstallment.update({
        where: { id: instId },
        data: {
          scheduledDate: data.scheduledDate,
          expectedAmount: data.expectedAmount,
          paidAmount: data.paidAmount,
          status: data.status,
        },
      });
    }

    const allInstallmentsPaid = Array.from(finalInstallments.values()).every(
      (i) => i.status === InstallmentStatus.PAID,
    );
    const nextDebtStatus = allInstallmentsPaid
      ? DebtStatus.PAID
      : existing.status === DebtStatus.PAID
        ? DebtStatus.ACTIVE
        : existing.status;

    let nextUsdSnapshot = Number(existing.amountUsdSnapshot);
    if (nextPrincipal !== oldPrincipal || nextCurrency !== existing.currency) {
      try {
        const conv = await this.transactionsService.resolveHistoricalConversion(
          nextPrincipal,
          nextCurrency,
          existing.startDate,
        );
        nextUsdSnapshot = conv.amountUsd;
      } catch {
        nextUsdSnapshot =
          nextCurrency === Currency.USD || nextCurrency === Currency.USDT ? nextPrincipal : 0;
      }
    }

    const latestInstallmentDate = proposedInstallments.reduce<Date | null>((max, inst) => {
      return !max || inst.scheduledDate > max ? inst.scheduledDate : max;
    }, null);

    const nextDueDate = dto.dueDate
      ? new Date(`${dto.dueDate.slice(0, 10)}T00:00:00.000Z`)
      : latestInstallmentDate ?? existing.dueDate;

    const updated = await this.prisma.debtLoan.update({
      where: { id },
      data: {
        ...(dto.contactId !== undefined ? { contactId: dto.contactId } : {}),
        ...(dto.direction !== undefined ? { direction: dto.direction } : {}),
        ...(dto.currency !== undefined ? { currency: dto.currency } : {}),
        ...(dto.allowOverpayment !== undefined ? { allowOverpayment: dto.allowOverpayment } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
        principalAmount: nextPrincipal,
        amountUsdSnapshot: nextUsdSnapshot,
        status: nextDebtStatus,
        dueDate: nextDueDate,
      },
      include: {
        contact: true,
        installments: { orderBy: { scheduledDate: 'asc' } },
      },
    });

    return this.serializeDebt(updated);
  }

  async payInstallment(
    userId: string,
    debtId: string,
    installmentId: string,
    dto: PayInstallmentDto,
  ) {
    const debt = await this.prisma.debtLoan.findFirst({
      where: { id: debtId, userId },
      include: {
        contact: true,
        installments: { orderBy: { scheduledDate: 'asc' } },
      },
    });

    if (!debt) {
      throw new NotFoundException('Préstamo o deuda no encontrado.');
    }

    const installment = debt.installments.find((i) => i.id === installmentId);
    if (!installment) {
      throw new NotFoundException('Cuota no encontrada.');
    }

    if (installment.status === InstallmentStatus.PAID) {
      throw new BadRequestException('Esta cuota ya fue pagada completamente.');
    }

    const totalDebtRemaining = this.round2(
      debt.installments.reduce(
        (acc, row) => acc + Math.max(Number(row.expectedAmount) - Number(row.paidAmount), 0),
        0,
      ),
    );
    if (!debt.allowOverpayment && dto.amount > totalDebtRemaining + 0.005) {
      throw new BadRequestException(
        `El monto supera el saldo pendiente total de la deuda (${totalDebtRemaining.toFixed(2)} ${debt.currency}). Activa "Permitir saldo a favor" en la deuda si deseas registrar un excedente.`,
      );
    }

    const expected = Number(installment.expectedAmount);
    const alreadyPaid = Number(installment.paidAmount);
    const installmentRemaining = this.round2(Math.max(expected - alreadyPaid, 0));
    const appliedToCurrent = this.round2(Math.min(dto.amount, installmentRemaining));
    let excessPayment = this.round2(Math.max(dto.amount - appliedToCurrent, 0));
    const newPaid = this.round2(alreadyPaid + appliedToCurrent);
    const newStatus = newPaid >= expected ? InstallmentStatus.PAID : InstallmentStatus.PARTIAL;

    let createdTxId: string | undefined;

    if (dto.createTransaction !== false) {
      const txType =
        debt.direction === DebtDirection.I_OWE ? TransactionType.EXPENSE : TransactionType.INCOME;
      const actionLabel =
        debt.direction === DebtDirection.I_OWE ? 'Pago de deuda a' : 'Cobro de préstamo de';

      const paymentDate = dto.paymentDate ? new Date(`${dto.paymentDate.slice(0, 10)}T12:00:00.000Z`) : new Date();
      let txCurrency: Currency = dto.paymentCurrency ?? debt.currency;
      let txAmount = dto.amount;
      let effectiveManualRate = dto.manualRate;

      if (txCurrency !== debt.currency) {
        if (dto.paymentAmount && dto.paymentAmount > 0) {
          txAmount = this.round2(dto.paymentAmount);
          if (!effectiveManualRate) {
            if (
              txCurrency === Currency.VES &&
              (debt.currency === Currency.USD || debt.currency === Currency.USDT)
            ) {
              effectiveManualRate = Math.round((txAmount / dto.amount) * 10000) / 10000;
            } else if (
              debt.currency === Currency.VES &&
              (txCurrency === Currency.USD || txCurrency === Currency.USDT)
            ) {
              effectiveManualRate = Math.round((dto.amount / txAmount) * 10000) / 10000;
            }
          }
        } else {
          const conv = await this.transactionsService.resolveHistoricalConversion(
            dto.amount,
            debt.currency,
            paymentDate,
            dto.manualRate,
          );
          txAmount = txCurrency === Currency.VES ? conv.amountVes : conv.amountUsd;
        }
      }

      const descBase = `${actionLabel} ${debt.contact.name}`;
      const description = dto.notes?.trim() ? `${descBase} · ${dto.notes.trim()}` : descBase;

      const tx = await this.transactionsService.create(userId, {
        type: txType,
        originalAmount: txAmount,
        originalCurrency: txCurrency,
        transactionDate: dto.paymentDate ? `${dto.paymentDate.slice(0, 10)}T12:00:00.000Z` : undefined,
        description,
        reference: dto.reference?.trim() || undefined,
        receiptId: dto.receiptId || undefined,
        accountId: dto.accountId,
        contactId: debt.contactId,
        manualRate: effectiveManualRate,
      });

      createdTxId = tx.id;
    }

    await this.prisma.debtInstallment.update({
      where: { id: installment.id },
      data: {
        paidAmount: newPaid,
        status: newStatus,
        ...(createdTxId && !installment.transactionId ? { transactionId: createdTxId } : {}),
      },
    });

    // Waterfall any overpayment automatically across subsequent unpaid installments
    if (excessPayment > 0) {
      const otherPending = debt.installments.filter(
        (i) => i.id !== installment.id && i.status !== InstallmentStatus.PAID,
      );

      let lastTouchedId = installment.id;
      let lastTouchedPaid = newPaid;

      for (const nextInst of otherPending) {
        if (excessPayment <= 0) break;
        const nextExpected = Number(nextInst.expectedAmount);
        const nextAlreadyPaid = Number(nextInst.paidAmount);
        const nextRemaining = this.round2(Math.max(nextExpected - nextAlreadyPaid, 0));
        if (nextRemaining <= 0) continue;

        const applied = this.round2(Math.min(excessPayment, nextRemaining));
        const updatedPaid = this.round2(nextAlreadyPaid + applied);
        const updatedStatus =
          updatedPaid >= nextExpected ? InstallmentStatus.PAID : InstallmentStatus.PARTIAL;

        await this.prisma.debtInstallment.update({
          where: { id: nextInst.id },
          data: {
            paidAmount: updatedPaid,
            status: updatedStatus,
            ...(createdTxId && !nextInst.transactionId ? { transactionId: createdTxId } : {}),
          },
        });

        excessPayment = this.round2(excessPayment - applied);
        lastTouchedId = nextInst.id;
        lastTouchedPaid = updatedPaid;
      }

      // If payment exceeded the entire remaining debt, preserve full paid amount on the last touched installment
      if (excessPayment > 0) {
        await this.prisma.debtInstallment.update({
          where: { id: lastTouchedId },
          data: {
            paidAmount: this.round2(lastTouchedPaid + excessPayment),
            status: InstallmentStatus.PAID,
          },
        });
      }
    }

    const refreshed = await this.prisma.debtLoan.findUniqueOrThrow({
      where: { id: debt.id },
      include: {
        contact: true,
        installments: { orderBy: { scheduledDate: 'asc' } },
      },
    });

    const allPaid = refreshed.installments.every((i) => i.status === InstallmentStatus.PAID);
    if (allPaid && refreshed.status !== DebtStatus.PAID) {
      const paidDebt = await this.prisma.debtLoan.update({
        where: { id: debt.id },
        data: { status: DebtStatus.PAID },
        include: {
          contact: true,
          installments: { orderBy: { scheduledDate: 'asc' } },
        },
      });
      return this.serializeDebt(paidDebt);
    }

    return this.serializeDebt(refreshed);
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.debtLoan.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Préstamo o deuda no encontrado.');
    }

    await this.prisma.debtLoan.delete({ where: { id } });
    return { deleted: true, id };
  }

  private buildInstallmentsSchedule(
    principalAmount: number,
    startDate: Date,
    dueDate: Date | null,
    installmentsCount: number,
    frequency: InstallmentFrequency,
    custom?: Array<{ scheduledDate: string; expectedAmount: number }>,
  ) {
    if (custom && custom.length > 0) {
      return custom.map((item) => ({
        scheduledDate: new Date(`${item.scheduledDate.slice(0, 10)}T00:00:00.000Z`),
        expectedAmount: this.round2(item.expectedAmount),
        paidAmount: 0,
        status: InstallmentStatus.PENDING,
      }));
    }

    const count = Math.max(installmentsCount, 1);
    if (count === 1) {
      return [
        {
          scheduledDate: dueDate ?? this.addInterval(startDate, 1, frequency),
          expectedAmount: this.round2(principalAmount),
          paidAmount: 0,
          status: InstallmentStatus.PENDING,
        },
      ];
    }

    const baseAmount = Math.floor((principalAmount / count) * 100) / 100;
    const remainder = this.round2(principalAmount - baseAmount * count);

    return Array.from({ length: count }, (_, idx) => ({
      scheduledDate: this.addInterval(startDate, idx + 1, frequency),
      expectedAmount: idx === count - 1 ? this.round2(baseAmount + remainder) : baseAmount,
      paidAmount: 0,
      status: InstallmentStatus.PENDING,
    }));
  }

  private addInterval(baseDate: Date, step: number, frequency: InstallmentFrequency): Date {
    const d = new Date(baseDate.getTime());
    if (frequency === InstallmentFrequency.WEEKLY) {
      d.setUTCDate(d.getUTCDate() + step * 7);
    } else if (frequency === InstallmentFrequency.BIWEEKLY) {
      d.setUTCDate(d.getUTCDate() + step * 15);
    } else {
      d.setUTCMonth(d.getUTCMonth() + step);
    }
    return d;
  }

  private round2(value: number): number {
    return Math.round(value * 100) / 100;
  }

  private serializeDebt(
    debt: {
      id: string;
      userId: string;
      contactId: string;
      direction: DebtDirection;
      principalAmount: unknown;
      currency: Currency;
      amountUsdSnapshot: unknown;
      status: DebtStatus;
      startDate: Date;
      dueDate: Date | null;
      allowOverpayment?: boolean;
      notes: string | null;
      contact: { id: string; name: string; type: string };
      installments: Array<{
        id: string;
        scheduledDate: Date;
        expectedAmount: unknown;
        paidAmount: unknown;
        status: InstallmentStatus;
        transactionId: string | null;
      }>;
    },
    todayStr = new Date().toISOString().slice(0, 10),
  ) {
    const principalAmount = Number(debt.principalAmount);
    const amountUsdSnapshot = Number(debt.amountUsdSnapshot);

    const installments = debt.installments.map((inst) => {
      const scheduledDate = inst.scheduledDate.toISOString().slice(0, 10);
      const expectedAmount = Number(inst.expectedAmount);
      const paidAmount = Number(inst.paidAmount);
      const isOverdue =
        inst.status !== InstallmentStatus.PAID && scheduledDate < todayStr;

      return {
        id: inst.id,
        scheduledDate,
        expectedAmount,
        paidAmount,
        remainingAmount: this.round2(Math.max(expectedAmount - paidAmount, 0)),
        status: isOverdue ? InstallmentStatus.OVERDUE : inst.status,
        transactionId: inst.transactionId,
      };
    });

    const totalPaid = this.round2(installments.reduce((acc, i) => acc + i.paidAmount, 0));
    const remainingAmount = this.round2(Math.max(principalAmount - totalPaid, 0));
    const creditBalance = this.round2(Math.max(totalPaid - principalAmount, 0));
    const progressPercent =
      principalAmount > 0 ? Math.min(Math.round((totalPaid / principalAmount) * 100), 100) : 0;

    return {
      id: debt.id,
      direction: debt.direction,
      principalAmount,
      currency: debt.currency,
      amountUsdSnapshot,
      status: debt.status,
      startDate: debt.startDate.toISOString().slice(0, 10),
      dueDate: debt.dueDate ? debt.dueDate.toISOString().slice(0, 10) : null,
      allowOverpayment: Boolean(debt.allowOverpayment),
      notes: debt.notes,
      contact: debt.contact,
      totalPaid,
      remainingAmount,
      creditBalance,
      progressPercent,
      installments,
    };
  }
}
