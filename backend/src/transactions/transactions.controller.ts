import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Currency, TransactionType } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CreateTransactionDto } from './dto/create-transaction.dto';
import { CreateTransferDto } from './dto/create-transfer.dto';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'Historial completo de movimientos con filtros y resumen USD/Bs.' })
  @ApiQuery({ name: 'type', enum: TransactionType, required: false })
  @ApiQuery({ name: 'currency', enum: Currency, required: false })
  @ApiQuery({ name: 'categoryId', required: false })
  @ApiQuery({ name: 'contactId', required: false })
  @ApiQuery({ name: 'accountId', required: false })
  @ApiQuery({ name: 'from', required: false, example: '2026-12-01' })
  @ApiQuery({ name: 'to', required: false, example: '2026-12-31' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 25 })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('type') type?: TransactionType,
    @Query('currency') currency?: Currency,
    @Query('categoryId') categoryId?: string,
    @Query('contactId') contactId?: string,
    @Query('accountId') accountId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.transactionsService.findAll(user.userId, {
      type,
      currency,
      categoryId,
      contactId,
      accountId,
      from,
      to,
      search,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 25,
    });
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Obtener series mensuales y gastos por categoría en USD' })
  @ApiQuery({ name: 'months', required: false, example: 6 })
  analytics(@CurrentUser() user: AuthUser, @Query('months') months?: string) {
    return this.transactionsService.getAnalytics(user.userId, months ? Number(months) : 6);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener detalle de un movimiento' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.transactionsService.findOne(user.userId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Registrar gasto o ingreso con anclaje histórico USD / Bs.' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTransactionDto) {
    return this.transactionsService.create(user.userId, dto);
  }

  @Post('transfer')
  @ApiOperation({
    summary: 'Transferir dinero entre cuentas propias (misma o distinta moneda) con comisión bancaria opcional',
  })
  createTransfer(@CurrentUser() user: AuthUser, @Body() dto: CreateTransferDto) {
    return this.transactionsService.createTransfer(user.userId, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un movimiento' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.transactionsService.remove(user.userId, id);
  }
}
