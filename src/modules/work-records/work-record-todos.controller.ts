import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '../../common/decorators/user.decorator';
import { CompleteWorkRecordTodoDto } from './dto/complete-work-record-todo.dto';
import { CreateWorkRecordTodoDto } from './dto/create-work-record-todo.dto';
import { ReorderWorkRecordTodosDto } from './dto/reorder-work-record-todos.dto';
import { UpdateWorkRecordTodoDto } from './dto/update-work-record-todo.dto';
import { WorkRecordTodosService } from './work-record-todos.service';

@ApiTags('work-record-todos')
@ApiBearerAuth('access-token')
@Controller('work-record-todos')
export class WorkRecordTodosController {
  constructor(private readonly workRecordTodosService: WorkRecordTodosService) {}

  @ApiOperation({
    summary: '查询未完成 TODO 列表',
    description: '置顶项在前，其余按手动排序。',
  })
  @Get()
  list(@User('userId') userId: number) {
    return this.workRecordTodosService.list(userId);
  }

  @ApiOperation({ summary: '新增 TODO' })
  @ApiBody({ type: CreateWorkRecordTodoDto })
  @Post()
  create(
    @User('userId') userId: number,
    @Body() body: CreateWorkRecordTodoDto,
  ) {
    return this.workRecordTodosService.create(userId, body);
  }

  @ApiOperation({
    summary: '调整 TODO 顺序',
    description: 'ids 必须恰好等于当前全部未完成 TODO。',
  })
  @ApiBody({ type: ReorderWorkRecordTodosDto })
  @Put('reorder')
  reorder(
    @User('userId') userId: number,
    @Body() body: ReorderWorkRecordTodosDto,
  ) {
    return this.workRecordTodosService.reorder(userId, body);
  }

  @ApiOperation({ summary: '编辑 TODO（标题、主题、置顶）' })
  @ApiBody({ type: UpdateWorkRecordTodoDto })
  @Put(':id')
  update(
    @User('userId') userId: number,
    @Param('id') id: string,
    @Body() body: UpdateWorkRecordTodoDto,
  ) {
    return this.workRecordTodosService.update(userId, id, body);
  }

  @ApiOperation({
    summary: '完成 TODO',
    description: '在同一事务内生成工作记录并将 TODO 标记为已完成。',
  })
  @ApiBody({ type: CompleteWorkRecordTodoDto })
  @Post(':id/complete')
  complete(
    @User('userId') userId: number,
    @Param('id') id: string,
    @Body() body: CompleteWorkRecordTodoDto,
  ) {
    return this.workRecordTodosService.complete(userId, id, body);
  }

  @ApiOperation({ summary: '删除 TODO' })
  @Delete(':id')
  remove(@User('userId') userId: number, @Param('id') id: string) {
    return this.workRecordTodosService.remove(userId, id);
  }
}
