import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    if (process.env.DATABASE_URL) {
      try {
        await this.$connect();
      } catch (error) {
        console.warn('Prisma: no se pudo conectar a PostgreSQL al iniciar (verifica DATABASE_URL).');
      }
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
