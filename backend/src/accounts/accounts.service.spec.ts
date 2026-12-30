import { NotFoundException } from '@nestjs/common';
import { AccountType, Currency } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccountsService } from './accounts.service';

describe('AccountsService', () => {
  let service: AccountsService;
  let prisma: {
    account: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
    };
    transaction: {
      findMany: jest.Mock;
      deleteMany: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      account: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      transaction: {
        findMany: jest.fn().mockResolvedValue([]),
        deleteMany: jest.fn(),
      },
    };
    service = new AccountsService(prisma as unknown as PrismaService);
  });

  it('lists active accounts converting Decimal initialBalance to number', async () => {
    prisma.account.findMany.mockResolvedValue([
      {
        id: 'acc-1',
        userId: 'user-1',
        name: 'Efectivo USD',
        type: AccountType.CASH,
        currency: Currency.USD,
        initialBalance: '125.50',
        isActive: true,
      },
    ]);

    const result = await service.findAll('user-1');

    expect(result).toHaveLength(1);
    expect(result[0].initialBalance).toBe(125.5);
    expect(result[0].currentBalance).toBe(125.5);
  });

  it('creates an account with trimmed name', async () => {
    prisma.account.create.mockResolvedValue({
      id: 'acc-2',
      userId: 'user-1',
      name: 'Banesco Bs.',
      type: AccountType.BANK,
      currency: Currency.VES,
      initialBalance: '0.00',
      isActive: true,
    });

    const result = await service.create('user-1', {
      name: '  Banesco Bs.  ',
      type: AccountType.BANK,
      currency: Currency.VES,
    });

    expect(prisma.account.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ name: 'Banesco Bs.' }),
      }),
    );
    expect(result.initialBalance).toBe(0);
  });

  it('throws NotFoundException when archiving an account that does not belong to user', async () => {
    prisma.account.findFirst.mockResolvedValue(null);

    await expect(service.remove('user-1', 'missing-id')).rejects.toThrow(NotFoundException);
  });

  it('deletes associated transactions and archives an existing account', async () => {
    prisma.account.findFirst.mockResolvedValue({ id: 'acc-1', userId: 'user-1' });
    prisma.transaction.deleteMany.mockResolvedValue({ count: 3 });
    prisma.account.update.mockResolvedValue({ id: 'acc-1', isActive: false });

    const result = await service.remove('user-1', 'acc-1');

    expect(prisma.transaction.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', accountId: 'acc-1' },
    });
    expect(prisma.account.update).toHaveBeenCalledWith({
      where: { id: 'acc-1' },
      data: { isActive: false },
    });
    expect(result).toEqual({ deleted: true, id: 'acc-1', deletedTransactionsCount: 3 });
  });
});
