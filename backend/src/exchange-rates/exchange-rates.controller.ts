import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';
import { ExchangeRatesService } from './exchange-rates.service';

@ApiTags('Exchange Rates (BCV)')
@Controller('exchange-rates')
export class ExchangeRatesController {
  constructor(private readonly exchangeRatesService: ExchangeRatesService) {}

  @Get('latest')
  @ApiOperation({ summary: 'Obtener las últimas tasas registradas (BCV USD, BCV EUR, USDT)' })
  latest() {
    return this.exchangeRatesService.getLatestRates();
  }

  @Get()
  @ApiOperation({ summary: 'Listar historial de tasas de cambio' })
  @ApiQuery({ name: 'limit', required: false, example: 30 })
  list(@Query('limit') limit?: string) {
    return this.exchangeRatesService.listRates(limit ? Number(limit) : 30);
  }

  @Post('sync')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Sincronizar tasas BCV del día manualmente' })
  sync() {
    return this.exchangeRatesService.syncBcvRates();
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Registrar o actualizar una tasa de cambio manual' })
  upsert(@Body() dto: CreateExchangeRateDto) {
    return this.exchangeRatesService.upsertManualRate(dto);
  }
}
