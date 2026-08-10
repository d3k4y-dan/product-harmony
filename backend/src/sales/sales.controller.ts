import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { SalesService } from './sales.service';
import { CreateSalesOrderDto } from './dto/create-sales-order.dto';
import { ChangeSalesStatusDto, UpdateSalesOrderDto } from './dto/update-sales-order.dto';

interface AuthedRequest {
  user: { id: string; email: string; name: string };
}

@ApiTags('sales')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sales')
export class SalesController {
  constructor(private readonly service: SalesService) {}

  @Get()
  list(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('customer_id') customer_id?: string,
  ) {
    return this.service.list({ search, status, customer_id });
  }

  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.findOne(id);
  }

  /** System-issued delivery orders and invoices for this order. */
  @Get(':id/documents')
  documents(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.service.documents(id);
  }

  @Get(':id/documents/:docId/print')
  async print(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('docId', new ParseUUIDPipe()) docId: string,
    @Res() res: Response,
  ) {
    const html = await this.service.renderDocument(id, docId);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  }


  @Post()
  @Roles('admin', 'manager', 'sales')
  create(@Body() dto: CreateSalesOrderDto, @Req() req: AuthedRequest) {
    return this.service.create(dto, req.user.email);
  }

  @Patch(':id')
  @Roles('admin', 'manager', 'sales')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateSalesOrderDto,
    @Req() req: AuthedRequest,
  ) {
    return this.service.update(id, dto, req.user.email);
  }

  @Post(':id/status')
  @Roles('admin', 'manager', 'sales')
  changeStatus(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: ChangeSalesStatusDto,
    @Req() req: AuthedRequest,
  ) {
    return this.service.changeStatus(id, dto, req.user.email);
  }

  @Post(':id/payments')
  @Roles('admin', 'manager', 'sales')
  pay(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: { amount: number },
    @Req() req: AuthedRequest,
  ) {
    return this.service.recordPayment(id, Number(body?.amount), req.user.email);
  }

  @Delete(':id')
  @Roles('admin', 'manager')
  remove(@Param('id', new ParseUUIDPipe()) id: string, @Req() req: AuthedRequest) {
    return this.service.remove(id, req.user.email);
  }
}
