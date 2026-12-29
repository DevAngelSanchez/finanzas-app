import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { DebtDirection, DebtStatus } from '@prisma/client';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DebtsService } from './debts.service';
import { CreateDebtDto } from './dto/create-debt.dto';
import { PayInstallmentDto } from './dto/pay-installment.dto';
import { UpdateDebtDto } from './dto/update-debt.dto';

@ApiTags('Debts & Loans (Agenda)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('debts')
export class DebtsController {
  constructor(private readonly debtsService: DebtsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar préstamos y deudas con progreso y resumen USD' })
  @ApiQuery({ name: 'direction', enum: DebtDirection, required: false })
  @ApiQuery({ name: 'status', enum: DebtStatus, required: false })
  findAll(
    @CurrentUser() user: AuthUser,
    @Query('direction') direction?: DebtDirection,
    @Query('status') status?: DebtStatus,
  ) {
    return this.debtsService.findAll(user.userId, { direction, status });
  }

  @Get('schedule')
  @ApiOperation({ summary: 'Agenda cronológica de próximos pagos y cobros pendientes' })
  schedule(@CurrentUser() user: AuthUser) {
    return this.debtsService.getSchedule(user.userId);
  }

  @Post()
  @ApiOperation({ summary: 'Registrar un préstamo o deuda con cuotas agendadas' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateDebtDto) {
    return this.debtsService.create(user.userId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar un préstamo, deuda y las fechas/montos de su agenda de pagos' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateDebtDto,
  ) {
    return this.debtsService.update(user.userId, id, dto);
  }

  @Post(':id/installments/:installmentId/pay')
  @ApiOperation({ summary: 'Registrar pago o abono parcial de una cuota (crea movimiento automático)' })
  payInstallment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('installmentId') installmentId: string,
    @Body() dto: PayInstallmentDto,
  ) {
    return this.debtsService.payInstallment(user.userId, id, installmentId, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un préstamo o deuda' })
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.debtsService.remove(user.userId, id);
  }
}
