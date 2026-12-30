import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Currency, RateSource } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';

interface DolarApiResponse {
  promedio?: number;
  precio?: number;
  fechaActualizacion?: string;
}

@Injectable()
export class ExchangeRatesService implements OnModuleInit {
  private readonly logger = new Logger(ExchangeRatesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    // Sincronización inicial en segundo plano sin bloquear el arranque
    void this.syncBcvRates().catch((err) => {
      this.logger.warn(`Sincronización inicial BCV omitida: ${err?.message ?? err}`);
    });
  }

  @Cron('0 9,14,18 * * 1-5', { timeZone: 'America/Caracas' })
  async scheduledBcvSync() {
    this.logger.log('Ejecutando sincronización programada de tasas BCV...');
    await this.syncBcvRates();
  }

  async syncBcvRates() {
    const today = this.getCaracasDateOnly();
    const synced: Array<{ baseCurrency: Currency; rate: number; source: RateSource; rateDate: Date }> = [];
    const errors: string[] = [];

    const endpoints: Array<{
      url: string;
      baseCurrency: Currency;
      source: RateSource;
      label: string;
    }> = [
      {
        url: 'https://ve.dolarapi.com/v1/dolares/oficial',
        baseCurrency: Currency.USD,
        source: RateSource.BCV_USD,
        label: 'BCV USD',
      },
      {
        url: 'https://ve.dolarapi.com/v1/euros/oficial',
        baseCurrency: Currency.EUR,
        source: RateSource.BCV_EUR,
        label: 'BCV EUR',
      },
      {
        url: 'https://ve.dolarapi.com/v1/dolares/paralelo',
        baseCurrency: Currency.USDT,
        source: RateSource.USDT_REF,
        label: 'Referencia USDT',
      },
    ];

    for (const item of endpoints) {
      try {
        const res = await fetch(item.url, {
          signal: AbortSignal.timeout(8000),
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) {
          errors.push(`${item.label}: HTTP ${res.status}`);
          continue;
        }
        const data = (await res.json()) as DolarApiResponse;
        const rateValue = Number(data.promedio ?? data.precio);
        if (!Number.isFinite(rateValue) || rateValue <= 0) {
          errors.push(`${item.label}: valor inválido`);
          continue;
        }

        const saved = await this.prisma.exchangeRate.upsert({
          where: {
            rateDate_baseCurrency_targetCurrency_source: {
              rateDate: today,
              baseCurrency: item.baseCurrency,
              targetCurrency: Currency.VES,
              source: item.source,
            },
          },
          update: { rate: rateValue },
          create: {
            rateDate: today,
            baseCurrency: item.baseCurrency,
            targetCurrency: Currency.VES,
            rate: rateValue,
            source: item.source,
          },
        });

        synced.push({
          baseCurrency: saved.baseCurrency,
          rate: Number(saved.rate),
          source: saved.source,
          rateDate: saved.rateDate,
        });
      } catch (error) {
        errors.push(`${item.label}: ${error instanceof Error ? error.message : 'error de red'}`);
      }
    }

    return {
      syncedAt: new Date().toISOString(),
      date: today.toISOString().slice(0, 10),
      synced,
      errors,
    };
  }

  async getLatestRates() {
    const [bcvUsd, previousBcvUsd, bcvEur, usdtRef] = await Promise.all([
      this.prisma.exchangeRate.findFirst({
        where: { baseCurrency: Currency.USD, targetCurrency: Currency.VES, source: RateSource.BCV_USD },
        orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.exchangeRate.findFirst({
        where: { baseCurrency: Currency.USD, targetCurrency: Currency.VES, source: RateSource.BCV_USD },
        orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
        skip: 1,
      }),
      this.prisma.exchangeRate.findFirst({
        where: { baseCurrency: Currency.EUR, targetCurrency: Currency.VES, source: RateSource.BCV_EUR },
        orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
      }),
      this.prisma.exchangeRate.findFirst({
        where: { baseCurrency: Currency.USDT, targetCurrency: Currency.VES, source: RateSource.USDT_REF },
        orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
      }),
    ]);

    const format = (row: typeof bcvUsd) =>
      row
        ? {
            id: row.id,
            rateDate: row.rateDate.toISOString().slice(0, 10),
            baseCurrency: row.baseCurrency,
            targetCurrency: row.targetCurrency,
            rate: Number(row.rate),
            source: row.source,
          }
        : null;

    const currentRate = bcvUsd ? Number(bcvUsd.rate) : 0;
    const prevRate = previousBcvUsd ? Number(previousBcvUsd.rate) : 0;
    const bcvUsdChangePercent =
      currentRate > 0 && prevRate > 0 && currentRate !== prevRate
        ? Math.round(((currentRate - prevRate) / prevRate) * 10000) / 100
        : 0;

    return {
      bcvUsd: format(bcvUsd),
      previousBcvUsd: format(previousBcvUsd),
      bcvUsdChangePercent,
      bcvEur: format(bcvEur),
      usdtRef: format(usdtRef),
    };
  }

  async listRates(limit = 30) {
    const rows = await this.prisma.exchangeRate.findMany({
      orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
      take: Math.min(Math.max(limit, 1), 200),
    });

    return rows.map((row) => ({
      id: row.id,
      rateDate: row.rateDate.toISOString().slice(0, 10),
      baseCurrency: row.baseCurrency,
      targetCurrency: row.targetCurrency,
      rate: Number(row.rate),
      source: row.source,
      createdAt: row.createdAt,
    }));
  }

  async upsertManualRate(dto: CreateExchangeRateDto) {
    const dateOnly = new Date(`${dto.rateDate.slice(0, 10)}T00:00:00.000Z`);
    const targetCurrency = dto.targetCurrency ?? Currency.VES;
    const source = dto.source ?? RateSource.MANUAL;

    const saved = await this.prisma.exchangeRate.upsert({
      where: {
        rateDate_baseCurrency_targetCurrency_source: {
          rateDate: dateOnly,
          baseCurrency: dto.baseCurrency,
          targetCurrency,
          source,
        },
      },
      update: { rate: dto.rate },
      create: {
        rateDate: dateOnly,
        baseCurrency: dto.baseCurrency,
        targetCurrency,
        rate: dto.rate,
        source,
      },
    });

    return {
      id: saved.id,
      rateDate: saved.rateDate.toISOString().slice(0, 10),
      baseCurrency: saved.baseCurrency,
      targetCurrency: saved.targetCurrency,
      rate: Number(saved.rate),
      source: saved.source,
    };
  }

  async getRateForDate(baseCurrency: Currency, date: Date, source?: RateSource): Promise<number | null> {
    const dateOnly = new Date(`${date.toISOString().slice(0, 10)}T00:00:00.000Z`);
    const row = await this.prisma.exchangeRate.findFirst({
      where: {
        baseCurrency,
        targetCurrency: Currency.VES,
        ...(source ? { source } : {}),
        rateDate: { lte: dateOnly },
      },
      orderBy: [{ rateDate: 'desc' }, { createdAt: 'desc' }],
    });

    return row ? Number(row.rate) : null;
  }

  private getCaracasDateOnly(): Date {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Caracas',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const dateStr = formatter.format(new Date());
    return new Date(`${dateStr}T00:00:00.000Z`);
  }
}
