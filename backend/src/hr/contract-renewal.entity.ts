import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { EmployeeProfile } from './employee-profile.entity';

/**
 * Audit trail of contract extensions. Each row snapshots the period being
 * replaced and the new period, so the full contract history stays readable
 * even though the employee profile only carries the current dates.
 */
@Entity({ name: 'contract_renewals' })
export class ContractRenewal {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index()
  @Column({ name: 'employee_id', type: 'varchar', length: 36 })
  employee_id!: string;

  @ManyToOne(() => EmployeeProfile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'employee_id' })
  employee?: EmployeeProfile;

  @Column({ name: 'previous_start_date', type: 'date', nullable: true })
  previous_start_date!: string | null;

  @Column({ name: 'previous_end_date', type: 'date', nullable: true })
  previous_end_date!: string | null;

  @Column({ name: 'new_start_date', type: 'date' })
  new_start_date!: string;

  @Column({ name: 'new_end_date', type: 'date' })
  new_end_date!: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'datetime', precision: 6 })
  created_at!: Date;

  @Column({ name: 'created_by', type: 'varchar', length: 255, nullable: true })
  created_by!: string | null;
}
