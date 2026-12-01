import { ApiProperty } from '@nestjs/swagger';

export class CompleteWorkRecordTodoDto {
  @ApiProperty({
    description: '生成的工作记录日期（YYYY-MM-DD），由客户端按本地日期传入',
    example: '2026-08-18',
  })
  recordDate: string;
}
