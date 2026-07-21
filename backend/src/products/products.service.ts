import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, DataSource, Repository } from 'typeorm';
import { Product } from './product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';
import { Department } from '../master-data/department.entity';
import { BarcodeCounter } from '../master-data/barcode-counter.entity';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly repo: Repository<Product>,
    @InjectRepository(Department) private readonly deptRepo: Repository<Department>,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(q: QueryProductDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const qb = this.repo.createQueryBuilder('p').where('p.deleted_at IS NULL');

    if (q.search && q.search.trim()) {
      const term = `%${q.search.trim()}%`;
      qb.andWhere(
        new Brackets((b) =>
          b
            .where('p.productCode LIKE :term', { term })
            .orWhere('p.product_barcode LIKE :term', { term }),
        ),
      );
    }

    qb.orderBy('p.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  async findOne(id: string) {
    const product = await this.repo.findOne({ where: { id } });
    if (!product) throw new NotFoundException(`Product ${id} not found`);
    return product;
  }

  async create(dto: CreateProductDto, userEmail: string) {
    const dept = await this.deptRepo.findOne({ where: { id: dto.department_id } });
    if (!dept) throw new BadRequestException('Invalid department_id');

    // Product code: `${dept.code}-${descPart}-${timePart}`
    const descPart = dto.description.substring(0, 3).toUpperCase().replace(/\s/g, 'X');
    const timePart = Date.now().toString().slice(-6);
    const productCode = `${dept.code}-${descPart}-${timePart}`;

    // EAN-13 barcode from KSA company prefix + item sequence + check digit
    const product_barcode = await this.generateEan13();

    const existing = await this.repo.findOne({ where: { productCode } });
    if (existing) throw new ConflictException('Generated productCode collision, please retry');

    const entity = this.repo.create({
      ...dto,
      productCode,
      product_barcode,
      baseQty: dto.baseQty.toFixed(3),
      weight: dto.weight.toFixed(3),
      buyingPrice: dto.buyingPrice.toFixed(2),
      sellingPrice: dto.sellingPrice.toFixed(2),
      created_by: userEmail,
      updated_by: userEmail,
    });
    return this.repo.save(entity);
  }

  async update(id: string, dto: UpdateProductDto, userEmail: string) {
    const product = await this.findOne(id);
    // productCode and product_barcode are immutable after creation.
    const { productCode: _pc, product_barcode: _pb, ...safe } = dto;
    const patch: Partial<Product> = { ...safe, updated_by: userEmail };
    if (dto.baseQty !== undefined) patch.baseQty = dto.baseQty.toFixed(3);
    if (dto.weight !== undefined) patch.weight = dto.weight.toFixed(3);
    if (dto.buyingPrice !== undefined) patch.buyingPrice = dto.buyingPrice.toFixed(2);
    if (dto.sellingPrice !== undefined) patch.sellingPrice = dto.sellingPrice.toFixed(2);
    Object.assign(product, patch);
    return this.repo.save(product);
  }

  async remove(id: string, userEmail: string) {
    const product = await this.findOne(id);
    product.deleted_by = userEmail;
    await this.repo.save(product);
    await this.repo.softRemove(product);
    return { id, deleted: true };
  }

  // ---------- Barcode helpers ----------

  private async generateEan13(): Promise<string> {
    const prefix = (process.env.KSA_COMPANY_PREFIX ?? '6281234').replace(/\D/g, '');
    if (prefix.length < 4 || prefix.length > 11) {
      throw new BadRequestException(
        'KSA_COMPANY_PREFIX must be 4-11 numeric digits',
      );
    }

    const seq = await this.nextBarcodeSequence();
    const itemLen = 12 - prefix.length;
    const itemPart = String(seq).padStart(itemLen, '0').slice(-itemLen);
    const base12 = `${prefix}${itemPart}`;
    const check = this.ean13CheckDigit(base12);
    return `${base12}${check}`;
  }

  private async nextBarcodeSequence(): Promise<number> {
    return this.dataSource.transaction(async (tx) => {
      const row = await tx
        .getRepository(BarcodeCounter)
        .createQueryBuilder('c')
        .setLock('pessimistic_write')
        .where('c.id = :id', { id: 'default' })
        .getOne();

      const current = row ? Number(row.next_val) : 1;
      const next = current + 1;
      if (row) {
        await tx
          .getRepository(BarcodeCounter)
          .update({ id: 'default' }, { next_val: String(next) });
      } else {
        await tx
          .getRepository(BarcodeCounter)
          .save({ id: 'default', next_val: String(next) });
      }
      return current;
    });
  }

  private ean13CheckDigit(base12: string): number {
    if (!/^\d{12}$/.test(base12)) {
      throw new BadRequestException('EAN-13 base must be 12 digits');
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const d = base12.charCodeAt(i) - 48;
      sum += i % 2 === 0 ? d : d * 3;
    }
    return (10 - (sum % 10)) % 10;
  }
}
