import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WorkRecord } from './entities/work-record.entity';
import { WorkRecordTodo } from './entities/work-record-todo.entity';
import { WorkRecordTheme } from './entities/work-record-theme.entity';
import { WorkRecordTodosController } from './work-record-todos.controller';
import { WorkRecordTodosService } from './work-record-todos.service';
import { WorkRecordsController } from './work-records.controller';
import { WorkRecordsService } from './work-records.service';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WorkRecord, WorkRecordTheme, WorkRecordTodo]),
    AiModule,
  ],
  controllers: [WorkRecordsController, WorkRecordTodosController],
  providers: [WorkRecordsService, WorkRecordTodosService],
  exports: [WorkRecordsService],
})
export class WorkRecordsModule {}
