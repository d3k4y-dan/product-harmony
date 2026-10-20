import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Department } from './department.entity';
import { Uom } from './uom.entity';
import { Currency } from './currency.entity';
import { Role } from './role.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { cached } from '../common/cache';

const MASTER_TTL_SEC = 5 * 60; // master data changes rarely — cache for 5 minutes

@ApiTags('master-data')
@ApiCookieAuth()
@UseGuards(JwtAuthGuard)
@Controller('master-data')
export class MasterDataController {
  constructor(
    @InjectRepository(Department) private readonly deptRepo: Repository<Department>,
    @InjectRepository(Uom) private readonly uomRepo: Repository<Uom>,
    @InjectRepository(Currency) private readonly curRepo: Repository<Currency>,
    @InjectRepository(Role) private readonly roleRepo: Repository<Role>,
  ) {}

  @Get('departments')
  departments() {
    return cached('master:departments', MASTER_TTL_SEC, () =>
      this.deptRepo.find({ order: { name: 'ASC' } }),
    );
  }

  @Get('uoms')
  uoms() {
    return cached('master:uoms', MASTER_TTL_SEC, () => this.uomRepo.find({ order: { name: 'ASC' } }));
  }

  @Get('currencies')
  currencies() {
    return cached('master:currencies', MASTER_TTL_SEC, () =>
      this.curRepo.find({ order: { code: 'ASC' } }),
    );
  }

  @Get('roles')
  roles() {
    return cached('master:roles', MASTER_TTL_SEC, () => this.roleRepo.find({ order: { name: 'ASC' } }));
  }
}
