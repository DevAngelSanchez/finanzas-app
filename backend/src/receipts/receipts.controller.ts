import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConfirmReceiptDto } from './dto/confirm-receipt.dto';
import { ReceiptsService, UploadedReceiptFile } from './receipts.service';

@ApiTags('Receipts (AI Scanner)')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('receipts')
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar recibos escaneados recientes del usuario' })
  findAll(@CurrentUser() user: AuthUser) {
    return this.receiptsService.findAll(user.userId);
  }

  @Post('scan')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Subir foto de recibo/factura y extraer datos con Gemini IA' })
  scan(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedReceiptFile) {
    return this.receiptsService.scanReceipt(user.userId, file);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Subir imagen de comprobante como referencia sin análisis IA' })
  uploadOnly(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedReceiptFile) {
    return this.receiptsService.uploadReceiptOnly(user.userId, file);
  }

  @Post(':id/confirm')
  @ApiOperation({ summary: 'Confirmar borrador de recibo IA y guardar como movimiento' })
  confirm(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ConfirmReceiptDto,
  ) {
    return this.receiptsService.confirmReceipt(user.userId, id, dto);
  }

  @Get(':id/file')
  @ApiOperation({ summary: 'Obtener imagen original del recibo' })
  async getFile(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const { fullPath, mimeType } = await this.receiptsService.getReceiptFile(user.userId, id);
    res.setHeader('Content-Type', mimeType);
    return res.sendFile(fullPath, { root: process.cwd() });
  }
}
