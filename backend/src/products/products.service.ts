import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { Product } from './product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { QueryProductDto } from './dto/query-product.dto';

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly repo: Repository<Product>,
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
    const existing = await this.repo.findOne({
      where: { productCode: dto.productCode },
    });
    if (existing) throw new ConflictException('productCode must be unique');

    const entity = this.repo.create({
      ...dto,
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
    const { baseQty, weight, buyingPrice, sellingPrice, ...rest } = dto;
    const patch: Partial<Product> = {
      ...rest,
      updated_by: userEmail,
    };

    if (baseQty !== undefined) patch.baseQty = baseQty.toFixed(3);
    if (weight !== undefined) patch.weight = weight.toFixed(3);
    if (buyingPrice !== undefined) patch.buyingPrice = buyingPrice.toFixed(2);
    if (sellingPrice !== undefined) patch.sellingPrice = sellingPrice.toFixed(2);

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
}
