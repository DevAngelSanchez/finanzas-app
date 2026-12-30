import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  Currency,
  DebtDirection,
  DebtStatus,
  InstallmentStatus,
  RateSource,
  TransactionType,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { DebtsService } from './debts.service';
import { InstallmentFrequency } from './dto/create-debt.dto';

describe('DebtsService', () => {
  let service: DebtsService;
  let prisma: {
    contact: { findFirst: jest.Mock };
    debtLoan: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUniqueOrThrow: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    debtInstallment: {
      findMany: jest.Mock;
      update: jest.Mock;
    };
  };
  let transactionsService: {
    resolveHistoricalConversion: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(() => {
    prisma = {
      contact: { findFirst: jest.fn() },
      debtLoan: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      debtInstallment: {
        findMany: jest.fn(),
        update: jest.fn(),
      },
    };
    transactionsService = {
      resolveHistoricalConversion: jest.fn(),
      create: jest.fn(),
    };
    service = new DebtsService(
      prisma as unknown as PrismaService,
      transactionsService as unknown as TransactionsService,
    );
  });

  it('creates a debt split into 3 monthly installments summing exactly to principal', async () => {
    prisma.contact.findFirst.mockResolvedValue({ id: 'c-1', userId: 'u-1', name: 'Luis' });
    transactionsService.resolveHistoricalConversion.mockResolvedValue({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 100,
      amountVes: 5000,
    });

    prisma.debtLoan.create.mockImplementation(async ({ data }) => ({
      id: 'debt-1',
      ...data,
      contact: { id: 'c-1', name: 'Luis', type: 'PERSON' },
      installments: data.installments.create.map((inst: Record<string, unknown>, idx: number) => ({
        id: `inst-${idx + 1}`,
        ...inst,
        transactionId: null,
      })),
    }));

    const result = await service.create('u-1', {
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: 100,
      currency: Currency.USD,
      startDate: '2026-12-28',
      installmentsCount: 3,
      frequency: InstallmentFrequency.MONTHLY,
    });

    expect(result.installments).toHaveLength(3);
    const totalExpected =
      result.installments[0].expectedAmount +
      result.installments[1].expectedAmount +
      result.installments[2].expectedAmount;
    expect(Math.round(totalExpected * 100) / 100).toBe(100);
    expect(result.remainingAmount).toBe(100);
  });

  it('records a partial payment and creates a linked EXPENSE transaction when I_OWE', async () => {
    const baseDebt = {
      id: 'debt-1',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: '100.00',
      currency: Currency.USD,
      amountUsdSnapshot: '100.00',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Luis', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '100.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    transactionsService.create.mockResolvedValue({ id: 'tx-pay-1' });
    prisma.debtInstallment.update.mockResolvedValue({});
    prisma.debtLoan.findUniqueOrThrow.mockResolvedValue({
      ...baseDebt,
      installments: [
        {
          ...baseDebt.installments[0],
          paidAmount: '40.00',
          status: InstallmentStatus.PARTIAL,
          transactionId: 'tx-pay-1',
        },
      ],
    });

    const updated = await service.payInstallment('u-1', 'debt-1', 'inst-1', {
      amount: 40,
    });

    expect(transactionsService.create).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({
        type: TransactionType.EXPENSE,
        originalAmount: 40,
        contactId: 'c-1',
      }),
    );
    expect(prisma.debtInstallment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paidAmount: 40,
          status: InstallmentStatus.PARTIAL,
        }),
      }),
    );
    expect(updated.totalPaid).toBe(40);
    expect(updated.remainingAmount).toBe(60);
    expect(updated.status).toBe(DebtStatus.ACTIVE);
  });

  it('marks the whole debt as PAID once all installments are paid', async () => {
    const baseDebt = {
      id: 'debt-1',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.OWED_TO_ME,
      principalAmount: '50.00',
      currency: Currency.USD,
      amountUsdSnapshot: '50.00',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'María', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '50.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    const paidInstallmentDebt = {
      ...baseDebt,
      installments: [
        {
          ...baseDebt.installments[0],
          paidAmount: '50.00',
          status: InstallmentStatus.PAID,
          transactionId: 'tx-inc-1',
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    transactionsService.create.mockResolvedValue({ id: 'tx-inc-1' });
    prisma.debtInstallment.update.mockResolvedValue({});
    prisma.debtLoan.findUniqueOrThrow.mockResolvedValue(paidInstallmentDebt);
    prisma.debtLoan.update.mockResolvedValue({ ...paidInstallmentDebt, status: DebtStatus.PAID });

    const updated = await service.payInstallment('u-1', 'debt-1', 'inst-1', { amount: 50 });

    expect(transactionsService.create).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ type: TransactionType.INCOME }),
    );
    expect(updated.status).toBe(DebtStatus.PAID);
    expect(updated.progressPercent).toBe(100);
  });

  it('rejects paying an already PAID installment and missing debts', async () => {
    prisma.debtLoan.findFirst.mockResolvedValueOnce(null);
    await expect(service.payInstallment('u-1', 'missing', 'i-1', { amount: 10 })).rejects.toThrow(
      NotFoundException,
    );

    prisma.debtLoan.findFirst.mockResolvedValueOnce({
      id: 'debt-1',
      contact: { id: 'c-1', name: 'Test' },
      installments: [{ id: 'i-1', status: InstallmentStatus.PAID }],
    });
    await expect(service.payInstallment('u-1', 'debt-1', 'i-1', { amount: 10 })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('updates a debt and reschedules its installment dates and amounts', async () => {
    const baseDebt = {
      id: 'debt-1',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: '100.00',
      currency: Currency.USD,
      amountUsdSnapshot: '100.00',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: 'Vieja nota',
      contact: { id: 'c-1', name: 'Luis', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '100.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    prisma.debtInstallment.update.mockResolvedValue({});
    transactionsService.resolveHistoricalConversion.mockResolvedValue({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 120,
      amountVes: 6000,
    });
    prisma.debtLoan.update.mockResolvedValue({
      ...baseDebt,
      principalAmount: '120.00',
      amountUsdSnapshot: '120.00',
      notes: 'Nota actualizada',
      dueDate: new Date('2027-02-10T00:00:00.000Z'),
      installments: [
        {
          ...baseDebt.installments[0],
          scheduledDate: new Date('2027-02-10T00:00:00.000Z'),
          expectedAmount: '120.00',
        },
      ],
    });

    const result = await service.update('u-1', 'debt-1', {
      notes: 'Nota actualizada',
      installments: [{ id: 'inst-1', scheduledDate: '2027-02-10', expectedAmount: 120 }],
    });

    expect(prisma.debtInstallment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'inst-1' },
        data: expect.objectContaining({ expectedAmount: 120 }),
      }),
    );
    expect(result.principalAmount).toBe(120);
    expect(result.notes).toBe('Nota actualizada');
    expect(result.installments[0].scheduledDate).toBe('2027-02-10');
  });

  it('records cross-currency debt payment (16.70 USDT received as 918.50 VES in BDV) with reference', async () => {
    const baseDebt = {
      id: 'debt-usdt',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.OWED_TO_ME,
      principalAmount: '100.25',
      currency: Currency.USDT,
      amountUsdSnapshot: '100.25',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Pedro', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '16.70',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    transactionsService.create.mockResolvedValue({ id: 'tx-ves-1' });
    prisma.debtInstallment.update.mockResolvedValue({});
    prisma.debtLoan.findUniqueOrThrow.mockResolvedValue({
      ...baseDebt,
      installments: [
        {
          ...baseDebt.installments[0],
          paidAmount: '16.70',
          status: InstallmentStatus.PAID,
          transactionId: 'tx-ves-1',
        },
      ],
    });
    prisma.debtLoan.update.mockResolvedValue({ ...baseDebt, status: DebtStatus.PAID });

    await service.payInstallment('u-1', 'debt-usdt', 'inst-1', {
      amount: 16.7,
      paymentCurrency: Currency.VES,
      paymentAmount: 918.5,
      accountId: 'acc-bdv',
      reference: '008544',
    });

    expect(transactionsService.create).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({
        type: TransactionType.INCOME,
        originalAmount: 918.5,
        originalCurrency: Currency.VES,
        accountId: 'acc-bdv',
        reference: '008544',
        manualRate: 55,
      }),
    );
    expect(prisma.debtInstallment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ paidAmount: 16.7, status: InstallmentStatus.PAID }),
      }),
    );
  });

  it('cascades overpayment across subsequent pending installments automatically', async () => {
    const baseDebt = {
      id: 'debt-cascade',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.OWED_TO_ME,
      principalAmount: '50.10',
      currency: Currency.USDT,
      amountUsdSnapshot: '50.10',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-03-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Carlos', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '16.70',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
        {
          id: 'inst-2',
          scheduledDate: new Date('2027-02-01T00:00:00.000Z'),
          expectedAmount: '16.70',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
        {
          id: 'inst-3',
          scheduledDate: new Date('2027-03-01T00:00:00.000Z'),
          expectedAmount: '16.70',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    transactionsService.create.mockResolvedValue({ id: 'tx-over-1' });
    prisma.debtInstallment.update.mockResolvedValue({});
    prisma.debtLoan.findUniqueOrThrow.mockResolvedValue({
      ...baseDebt,
      installments: [
        { ...baseDebt.installments[0], paidAmount: '16.70', status: InstallmentStatus.PAID },
        { ...baseDebt.installments[1], paidAmount: '16.70', status: InstallmentStatus.PAID },
        { ...baseDebt.installments[2], paidAmount: '1.60', status: InstallmentStatus.PARTIAL },
      ],
    });

    await service.payInstallment('u-1', 'debt-cascade', 'inst-1', { amount: 35 });

    expect(prisma.debtInstallment.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'inst-1' },
        data: expect.objectContaining({ paidAmount: 16.7, status: InstallmentStatus.PAID }),
      }),
    );
    expect(prisma.debtInstallment.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        where: { id: 'inst-2' },
        data: expect.objectContaining({ paidAmount: 16.7, status: InstallmentStatus.PAID }),
      }),
    );
    expect(prisma.debtInstallment.update).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        where: { id: 'inst-3' },
        data: expect.objectContaining({ paidAmount: 1.6, status: InstallmentStatus.PARTIAL }),
      }),
    );
  });

  it('reconciles paid/overpaid installments and debt status when editing a debt', async () => {
    const existingDebt = {
      id: 'debt-edit-paid',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: '100.00',
      currency: Currency.USD,
      amountUsdSnapshot: '100.00',
      status: DebtStatus.ACTIVE,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-02-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Ana', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '50.00',
          paidAmount: '70.00', // prior overpayment before cascade fix
          status: InstallmentStatus.PAID,
          transactionId: 'tx-1',
        },
        {
          id: 'inst-2',
          scheduledDate: new Date('2027-02-01T00:00:00.000Z'),
          expectedAmount: '50.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(existingDebt);
    prisma.debtInstallment.update.mockResolvedValue({});
    transactionsService.resolveHistoricalConversion.mockResolvedValue({
      exchangeRateUsed: 50,
      rateSource: RateSource.BCV_USD,
      amountUsd: 70,
      amountVes: 3500,
    });
    prisma.debtLoan.update.mockResolvedValue({
      ...existingDebt,
      principalAmount: '70.00',
      status: DebtStatus.PAID,
      installments: [
        { ...existingDebt.installments[0], expectedAmount: '50.00', paidAmount: '50.00', status: InstallmentStatus.PAID },
        { ...existingDebt.installments[1], expectedAmount: '20.00', paidAmount: '20.00', status: InstallmentStatus.PAID },
      ],
    });

    await service.update('u-1', 'debt-edit-paid', {
      installments: [
        { id: 'inst-1', scheduledDate: '2027-01-01', expectedAmount: 50 },
        { id: 'inst-2', scheduledDate: '2027-02-01', expectedAmount: 20 },
      ],
    });

    expect(prisma.debtInstallment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'inst-1' },
        data: expect.objectContaining({ expectedAmount: 50, paidAmount: 50, status: InstallmentStatus.PAID }),
      }),
    );
    expect(prisma.debtInstallment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'inst-2' },
        data: expect.objectContaining({ expectedAmount: 20, paidAmount: 20, status: InstallmentStatus.PAID }),
      }),
    );
    expect(prisma.debtLoan.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ principalAmount: 70, status: DebtStatus.PAID }),
      }),
    );
  });

  it('rejects paying more than total debt remaining when allowOverpayment is false', async () => {
    prisma.debtLoan.findFirst.mockResolvedValue({
      id: 'debt-strict',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: '50.00',
      currency: Currency.USD,
      amountUsdSnapshot: '50.00',
      status: DebtStatus.ACTIVE,
      allowOverpayment: false,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Luis', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '50.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    });

    await expect(
      service.payInstallment('u-1', 'debt-strict', 'inst-1', { amount: 60 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('allows overpayment and computes creditBalance when allowOverpayment is true', async () => {
    const baseDebt = {
      id: 'debt-credit',
      userId: 'u-1',
      contactId: 'c-1',
      direction: DebtDirection.I_OWE,
      principalAmount: '50.00',
      currency: Currency.USD,
      amountUsdSnapshot: '50.00',
      status: DebtStatus.ACTIVE,
      allowOverpayment: true,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      dueDate: new Date('2027-01-01T00:00:00.000Z'),
      notes: null,
      contact: { id: 'c-1', name: 'Luis', type: 'PERSON' },
      installments: [
        {
          id: 'inst-1',
          scheduledDate: new Date('2027-01-01T00:00:00.000Z'),
          expectedAmount: '50.00',
          paidAmount: '0.00',
          status: InstallmentStatus.PENDING,
          transactionId: null,
        },
      ],
    };

    const paidWithCredit = {
      ...baseDebt,
      status: DebtStatus.PAID,
      installments: [
        {
          ...baseDebt.installments[0],
          paidAmount: '65.00',
          status: InstallmentStatus.PAID,
          transactionId: 'tx-cred-1',
        },
      ],
    };

    prisma.debtLoan.findFirst.mockResolvedValue(baseDebt);
    transactionsService.create.mockResolvedValue({ id: 'tx-cred-1' });
    prisma.debtInstallment.update.mockResolvedValue({});
    prisma.debtLoan.findUniqueOrThrow.mockResolvedValue({
      ...paidWithCredit,
      status: DebtStatus.ACTIVE,
    });
    prisma.debtLoan.update.mockResolvedValue(paidWithCredit);

    const res = await service.payInstallment('u-1', 'debt-credit', 'inst-1', { amount: 65 });

    expect(res.status).toBe(DebtStatus.PAID);
    expect(res.totalPaid).toBe(65);
    expect(res.remainingAmount).toBe(0);
    expect(res.creditBalance).toBe(15);
    expect(res.allowOverpayment).toBe(true);
  });
});
