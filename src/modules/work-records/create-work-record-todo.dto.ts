import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateWorkRecordTodoDto {
  @ApiProperty({
    description: 'TODO 标题',
    maxLength: 200,
    example: '整理本周周报',
  })
  title: string;

  @ApiPropertyOptional({
    description: '主题 ID，不传或传 null 表示不指定主题',
    example: 3,
    nullable: true,
  })
  themeId?: number | null;
}
