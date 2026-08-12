import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SalesOrder } from './sales-order.entity';
import { SalesOrderItem } from './sales-order-item.entity';
import { SalesDocument } from './sales-document.entity';
import { SalesPayment } from './sales-payment.entity';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { Customer } from '../customers/customer.entity';
import { Product } from '../products/product.entity';
import { Currency } from '../master-data/currency.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SalesOrder,
      SalesOrderItem,
      SalesDocument,
      SalesPayment,
      Customer,
      Product,
      Currency,
    ]),
  ],
  providers: [SalesService],
  controllers: [SalesController],
  exports: [SalesService],
})
export class SalesModule {}
