import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { WorkRecordTheme } from './work-record-theme.entity';

@Entity({ name: 'work_record_todo', synchronize: false })
export class WorkRecordTodo {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: number;

  @Column({ name: 'user_id', type: 'bigint' })
  user_id: number;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ name: 'theme_id', type: 'bigint', nullable: true })
  theme_id: number | null;

  @ManyToOne(() => WorkRecordTheme, { nullable: true })
  @JoinColumn({ name: 'theme_id' })
  theme: WorkRecordTheme | null;

  @Column({ name: 'is_pinned', type: 'boolean', default: false })
  is_pinned: boolean;

  @Column({ name: 'sort_no', type: 'int', default: 0 })
  sort_no: number;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @Column({ name: 'record_id', type: 'bigint', nullable: true })
  record_id: number | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updated_at: Date;
}
