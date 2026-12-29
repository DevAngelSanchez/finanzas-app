import { ConflictException, NotFoundException } from '@nestjs/common';
import { CategoryType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CategoriesService } from './categories.service';

describe('CategoriesService', () => {
  let service: CategoriesService;
  let prisma: {
    category: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    prisma = {
      category: {
        findMany: jest.fn(),
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    service = new CategoriesService(prisma as unknown as PrismaService);
  });

  it('creates a category when name + type is unique for the user', async () => {
    prisma.category.findUnique.mockResolvedValue(null);
    prisma.category.create.mockResolvedValue({
      id: 'cat-1',
      userId: 'user-1',
      name: 'Supermercado',
      type: CategoryType.EXPENSE,
      color: '#10b981',
    });

    const result = await service.create('user-1', {
      name: 'Supermercado',
      type: CategoryType.EXPENSE,
    });

    expect(result.name).toBe('Supermercado');
  });

  it('throws ConflictException when creating a duplicate category', async () => {
    prisma.category.findUnique.mockResolvedValue({ id: 'cat-1' });

    await expect(
      service.create('user-1', { name: 'Supermercado', type: CategoryType.EXPENSE }),
    ).rejects.toThrow(ConflictException);
  });

  it('throws NotFoundException when deleting a non-existent category', async () => {
    prisma.category.findFirst.mockResolvedValue(null);

    await expect(service.remove('user-1', 'missing-id')).rejects.toThrow(NotFoundException);
  });
});
