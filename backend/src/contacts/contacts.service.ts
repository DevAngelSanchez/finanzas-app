import { Injectable, NotFoundException } from '@nestjs/common';
import { ContactType, TransactionType } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';

@Injectable()
export class ContactsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string, filters?: { type?: ContactType; search?: string }) {
    const search = filters?.search?.trim();

    const contacts = await this.prisma.contact.findMany({
      where: {
        userId,
        ...(filters?.type ? { type: filters.type } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { documentId: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        transactions: {
          select: {
            type: true,
            amountUsd: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    return contacts.map(({ transactions, ...contact }) => {
      let totalPaidUsd = 0;
      let totalReceivedUsd = 0;

      for (const tx of transactions) {
        const usd = Number(tx.amountUsd);
        if (tx.type === TransactionType.EXPENSE) {
          totalPaidUsd += usd;
        } else if (tx.type === TransactionType.INCOME) {
          totalReceivedUsd += usd;
        }
      }

      return {
        ...contact,
        transactionsCount: transactions.length,
        totalPaidUsd: Math.round(totalPaidUsd * 100) / 100,
        totalReceivedUsd: Math.round(totalReceivedUsd * 100) / 100,
      };
    });
  }

  async findOne(userId: string, id: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id, userId },
      include: {
        transactions: {
          orderBy: { transactionDate: 'desc' },
          take: 50,
          include: {
            category: true,
            account: true,
          },
        },
      },
    });

    if (!contact) {
      throw new NotFoundException('Contacto no encontrado.');
    }

    return {
      ...contact,
      transactions: contact.transactions.map((tx) => ({
        ...tx,
        originalAmount: Number(tx.originalAmount),
        exchangeRateUsed: Number(tx.exchangeRateUsed),
        amountUsd: Number(tx.amountUsd),
        amountVes: Number(tx.amountVes),
      })),
    };
  }

  create(userId: string, dto: CreateContactDto) {
    return this.prisma.contact.create({
      data: {
        userId,
        name: dto.name.trim(),
        type: dto.type ?? ContactType.PERSON,
        documentId: dto.documentId?.trim() || null,
        phone: dto.phone?.trim() || null,
        email: dto.email?.trim().toLowerCase() || null,
        notes: dto.notes?.trim() || null,
      },
    });
  }

  async update(userId: string, id: string, dto: UpdateContactDto) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Contacto no encontrado.');
    }

    return this.prisma.contact.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.documentId !== undefined ? { documentId: dto.documentId?.trim() || null } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone?.trim() || null } : {}),
        ...(dto.email !== undefined ? { email: dto.email?.trim().toLowerCase() || null } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes?.trim() || null } : {}),
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.contact.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException('Contacto no encontrado.');
    }

    await this.prisma.contact.delete({ where: { id } });
    return { deleted: true, id };
  }
}
