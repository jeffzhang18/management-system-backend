import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import { CompleteWorkRecordTodoDto } from './dto/complete-work-record-todo.dto';
import { CreateWorkRecordTodoDto } from './dto/create-work-record-todo.dto';
import { ReorderWorkRecordTodosDto } from './dto/reorder-work-record-todos.dto';
import { UpdateWorkRecordTodoDto } from './dto/update-work-record-todo.dto';
import { WorkRecordTodo } from './entities/work-record-todo.entity';
import { WorkRecordsService } from './work-records.service';

export const MAX_OPEN_TODOS = 100;

export type TodoDetail = {
  id: number;
  title: string;
  themeId: number | null;
  theme: {
    id: number;
    themeKey: string;
    themeName: string;
    color: string;
    isSystem: boolean;
  } | null;
  isPinned: boolean;
  sortNo: number;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class WorkRecordTodosService {
  constructor(
    @InjectRepository(WorkRecordTodo)
    private readonly todoRepository: Repository<WorkRecordTodo>,
    private readonly dataSource: DataSource,
    private readonly workRecordsService: WorkRecordsService,
  ) {}

  async list(userIdInput: number | string): Promise<TodoDetail[]> {
    const userId = this.normalizeUserId(userIdInput);
    const todos = await this.openTodosQuery(this.todoRepository, userId)
      .leftJoinAndSelect('todo.theme', 'theme')
      .orderBy('todo.is_pinned', 'DESC')
      .addOrderBy('todo.sort_no', 'ASC')
      .addOrderBy('todo.id', 'ASC')
      .getMany();

    return todos.map((todo) => this.mapTodoDetail(todo));
  }

  async create(
    userIdInput: number | string,
    payload: CreateWorkRecordTodoDto,
  ): Promise<TodoDetail> {
    const userId = this.normalizeUserId(userIdInput);
    const title = this.normalizeTitle(payload?.title);
    const themeId = await this.resolveOptionalThemeId(
      userId,
      payload?.themeId,
    );

    const openCount = await this.openTodosQuery(
      this.todoRepository,
      userId,
    ).getCount();
    if (openCount >= MAX_OPEN_TODOS) {
      throw new BadRequestException(
        `Cannot have more than ${MAX_OPEN_TODOS} open todos`,
      );
    }

    const bounds = await this.getSortBounds(userId);
    const saved = await this.todoRepository.save(
      this.todoRepository.create({
        user_id: userId,
        title,
        theme_id: themeId,
        is_pinned: false,
        sort_no: bounds.max + 1,
      }),
    );

    return this.getTodoDetail(userId, Number(saved.id));
  }

  async update(
    userIdInput: number | string,
    idInput: string | number,
    payload: UpdateWorkRecordTodoDto,
  ): Promise<TodoDetail> {
    const userId = this.normalizeUserId(userIdInput);
    const id = this.normalizeNumericId(idInput, 'id');
    const todo = await this.findOpenTodo(userId, id);

    todo.title = this.normalizeTitle(payload?.title);

    if (Object.prototype.hasOwnProperty.call(payload, 'themeId')) {
      todo.theme_id = await this.resolveOptionalThemeId(
        userId,
        payload.themeId,
      );
    }

    if (payload.isPinned !== undefined) {
      if (typeof payload.isPinned !== 'boolean') {
        throw new BadRequestException('isPinned must be a boolean');
      }
      if (payload.isPinned !== !!todo.is_pinned) {
        const bounds = await this.getSortBounds(userId);
        todo.is_pinned = payload.isPinned;
        todo.sort_no = payload.isPinned ? bounds.min - 1 : bounds.max + 1;
      }
    }

    todo.updated_at = new Date();
    await this.todoRepository.save(todo);
    return this.getTodoDetail(userId, id);
  }

  async reorder(
    userIdInput: number | string,
    payload: ReorderWorkRecordTodosDto,
  ): Promise<TodoDetail[]> {
    const userId = this.normalizeUserId(userIdInput);
    if (!Array.isArray(payload?.ids)) {
      throw new BadRequestException('ids must be an array');
    }

    const ids = payload.ids.map((id) => this.normalizeNumericId(id, 'ids'));
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('ids must not contain duplicates');
    }

    await this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(WorkRecordTodo);
      const current = await this.openTodosQuery(repository, userId)
        .setLock('pessimistic_write')
        .getMany();

      const requested = new Set(ids);
      const matches =
        current.length === ids.length &&
        current.every((todo) => requested.has(Number(todo.id)));
      if (!matches) {
        throw new BadRequestException(
          'ids must match exactly the current open todos',
        );
      }

      const updatedAt = new Date();
      for (const [index, id] of ids.entries()) {
        await repository.update(
          { id, user_id: userId },
          { sort_no: index, updated_at: updatedAt },
        );
      }
    });

    return this.list(userId);
  }

  async complete(
    userIdInput: number | string,
    idInput: string | number,
    payload: CompleteWorkRecordTodoDto,
  ) {
    const userId = this.normalizeUserId(userIdInput);
    const id = this.normalizeNumericId(idInput, 'id');

    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(WorkRecordTodo);
      const todo = await repository
        .createQueryBuilder('todo')
        .setLock('pessimistic_write')
        .where('todo.id = :id', { id })
        .andWhere('todo.user_id = :userId', { userId })
        .andWhere('todo.deleted_at IS NULL')
        .getOne();

      if (!todo) {
        throw new NotFoundException('Todo not found');
      }
      if (todo.completed_at) {
        throw new ConflictException('Todo is already completed');
      }

      const record = await this.workRecordsService.createRecord(
        userId,
        {
          recordDate: payload?.recordDate,
          title: todo.title,
          themeId: todo.theme_id === null ? undefined : Number(todo.theme_id),
        },
        manager,
      );

      const now = new Date();
      todo.completed_at = now;
      todo.record_id = record.id;
      todo.updated_at = now;
      await repository.save(todo);

      return { todoId: id, record };
    });
  }

  async remove(userIdInput: number | string, idInput: string | number) {
    const userId = this.normalizeUserId(userIdInput);
    const id = this.normalizeNumericId(idInput, 'id');
    const todo = await this.findOpenTodo(userId, id);

    const deletedAt = new Date();
    todo.deleted_at = deletedAt;
    todo.updated_at = deletedAt;
    await this.todoRepository.save(todo);

    return { id, deletedAt };
  }

  private openTodosQuery(repository: Repository<WorkRecordTodo>, userId: number) {
    return repository
      .createQueryBuilder('todo')
      .where('todo.user_id = :userId', { userId })
      .andWhere('todo.deleted_at IS NULL')
      .andWhere('todo.completed_at IS NULL');
  }

  private async getSortBounds(userId: number) {
    const row = await this.openTodosQuery(this.todoRepository, userId)
      .select('COALESCE(MAX(todo.sort_no), 0)', 'max')
      .addSelect('COALESCE(MIN(todo.sort_no), 0)', 'min')
      .getRawOne<{ max: number | string; min: number | string }>();

    return { max: Number(row?.max ?? 0), min: Number(row?.min ?? 0) };
  }

  private async findOpenTodo(userId: number, id: number) {
    const todo = await this.todoRepository.findOne({
      where: {
        id,
        user_id: userId,
        deleted_at: IsNull(),
        completed_at: IsNull(),
      },
    });

    if (!todo) {
      throw new NotFoundException('Todo not found');
    }

    return todo;
  }

  private async getTodoDetail(userId: number, id: number) {
    const todo = await this.openTodosQuery(this.todoRepository, userId)
      .leftJoinAndSelect('todo.theme', 'theme')
      .andWhere('todo.id = :id', { id })
      .getOne();

    if (!todo) {
      throw new NotFoundException('Todo not found');
    }

    return this.mapTodoDetail(todo);
  }

  private async resolveOptionalThemeId(
    userId: number,
    themeId: unknown,
  ): Promise<number | null> {
    if (themeId === undefined || themeId === null) {
      return null;
    }

    return this.workRecordsService.assertThemeAvailable(userId, themeId);
  }

  private mapTodoDetail(todo: WorkRecordTodo): TodoDetail {
    const theme = todo.theme;

    return {
      id: Number(todo.id),
      title: todo.title,
      themeId:
        todo.theme_id === null || todo.theme_id === undefined
          ? null
          : Number(todo.theme_id),
      theme: theme
        ? {
            id: Number(theme.id),
            themeKey: theme.theme_key,
            themeName: theme.theme_name,
            color: theme.color,
            isSystem: !!theme.is_system,
          }
        : null,
      isPinned: !!todo.is_pinned,
      sortNo: Number(todo.sort_no || 0),
      createdAt: todo.created_at,
      updatedAt: todo.updated_at,
    };
  }

  private normalizeUserId(userIdInput: number | string): number {
    const userId = Number(userIdInput);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new BadRequestException('Invalid user id from token payload');
    }
    return userId;
  }

  private normalizeNumericId(value: unknown, fieldName: string): number {
    const id = Number(value);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestException(`${fieldName} must be a positive integer`);
    }
    return id;
  }

  private normalizeTitle(value: unknown): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('title must be a string');
    }

    const title = value.trim();
    if (!title) {
      throw new BadRequestException('title cannot be empty');
    }

    if (title.length > 200) {
      throw new BadRequestException('title cannot exceed 200 characters');
    }

    return title;
  }
}
