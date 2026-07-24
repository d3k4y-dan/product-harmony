import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StockDocumentsService } from './stock-documents.service';
import { CreateStockDocumentDto } from './dto/create-stock-document.dto';
import { renderDocumentHtml } from './document-templates';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Stock } from './stock.entity';

interface AuthedRequest {
  user: { id: string; email: string; name: string };
}

@ApiTags('stock-documents')
@Controller('stock')
export class StockDocumentsController {
  constructor(
    private readonly service: StockDocumentsService,
    @InjectRepository(Stock) private readonly stockRepo: Repository<Stock>,
  ) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get(':id/documents')
  list(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.listForStock(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post(':id/documents')
  create(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: CreateStockDocumentDto,
    @Req() req: AuthedRequest,
  ) {
    return this.service.createForStock(id, dto.doc_type, dto.payload, req.user.email);
  }

  /**
   * Printable HTML view of a document. Public GET so it can be opened in a new tab
   * without wiring an Authorization header; contains no PII beyond what's already
   * in the app. Swap for a signed URL if you need stricter access.
   */
  @Get('documents/:docId/pdf')
  @Header('Content-Type', 'text/html; charset=utf-8')
  async render(@Param('docId', new ParseUUIDPipe()) docId: string, @Res() res: Response) {
    const doc = await this.service.findOne(docId);
    const stock = await this.stockRepo.findOne({ where: { id: doc.stock_id } });
    if (!stock) {
      res.status(404).send('Stock not found');
      return;
    }
    res.send(renderDocumentHtml(doc, stock));
  }
}
