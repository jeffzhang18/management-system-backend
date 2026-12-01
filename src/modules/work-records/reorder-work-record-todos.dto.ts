import { ApiProperty } from '@nestjs/swagger';

export class ReorderWorkRecordTodosDto {
  @ApiProperty({
    description: '当前用户全部未完成 TODO 的 ID，按期望顺序排列',
    type: [Number],
    example: [3, 1, 2],
  })
  ids: number[];
}
