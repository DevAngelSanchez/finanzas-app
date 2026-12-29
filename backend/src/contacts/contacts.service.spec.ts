import { NotFoundException } from '@nestjs/common';
import { ContactType, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ContactsService } from './contacts.service';

describe('ContactsService', () => {
  let service: ContactsService;
  let prisma: {
    contact: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      contact: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new ContactsService(prisma as unknown as PrismaService);
  });

  it('aggregates totalPaidUsd and totalReceivedUsd per contact', async () => {
    prisma.contact.findMany.mockResolvedValue([
      {
        id: 'c-1',
        userId: 'u-1',
        name: 'Farmatodo',
        type: ContactType.COMPANY,
        transactions: [
          { type: TransactionType.EXPENSE, amountUsd: '12.50' },
          { type: TransactionType.EXPENSE, amountUsd: '7.50' },
          { type: TransactionType.INCOME, amountUsd: '2.00' },
        ],
      },
    ]);

    const result = await service.findAll('u-1');

    expect(result).toHaveLength(1);
    expect(result[0].transactionsCount).toBe(3);
    expect(result[0].totalPaidUsd).toBe(20);
    expect(result[0].totalReceivedUsd).toBe(2);
  });

  it('throws NotFoundException when contact does not exist', async () => {
    prisma.contact.findFirst.mockResolvedValue(null);

    await expect(service.findOne('u-1', 'missing')).rejects.toThrow(NotFoundException);
  });

  it('creates a company contact trimming inputs', async () => {
    prisma.contact.create.mockResolvedValue({
      id: 'c-2',
      userId: 'u-1',
      name: 'Excelsior Gama',
      type: ContactType.COMPANY,
    });

    const created = await service.create('u-1', {
      name: '  Excelsior Gama  ',
      type: ContactType.COMPANY,
    });

    expect(prisma.contact.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Excelsior Gama',
          type: ContactType.COMPANY,
        }),
      }),
    );
    expect(created.id).toBe('c-2');
  });
});
