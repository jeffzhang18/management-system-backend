import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateWorkRecordTodoDto {
  @ApiProperty({
    description: 'TODO 标题',
    maxLength: 200,
    example: '整理本周周报（更新）',
  })
  title: string;

  @ApiPropertyOptional({
    description: '主题 ID；不传表示保持不变，传 null 表示清空主题',
    example: 3,
    nullable: true,
  })
  themeId?: number | null;

  @ApiPropertyOptional({
    description: '是否置顶；不传表示保持不变',
    example: true,
  })
  isPinned?: boolean;
}
