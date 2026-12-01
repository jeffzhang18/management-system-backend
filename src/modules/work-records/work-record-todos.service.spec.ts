import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { WorkRecordTodo } from './entities/work-record-todo.entity';
import {
  MAX_OPEN_TODOS,
  WorkRecordTodosService,
} from './work-record-todos.service';
import { WorkRecordsService } from './work-records.service';

const todoFixture = (overrides: Partial<WorkRecordTodo> = {}) =>
  ({
    id: 1,
    user_id: 10,
    title: 'Write report',
    theme_id: null,
    theme: null,
    is_pinned: false,
    sort_no: 1,
    completed_at: null,
    deleted_at: null,
    record_id: null,
    created_at: new Date('2026-12-01T00:00:00Z'),
    updated_at: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  }) as WorkRecordTodo;

const createQueryBuilder = () => {
  const builder: Record<string, jest.Mock> = {
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
    getCount: jest.fn().mockResolvedValue(0),
    getRawOne: jest.fn().mockResolvedValue({ max: 0, min: 0 }),
  };
  for (const method of [
    'where',
    'andWhere',
    'leftJoinAndSelect',
    'orderBy',
    'addOrderBy',
    'setLock',
    'select',
    'addSelect',
  ]) {
    builder[method] = jest.fn().mockReturnValue(builder);
  }
  return builder;
};

describe('WorkRecordTodosService', () => {
  let queryBuilder: ReturnType<typeof createQueryBuilder>;
  let repository: {
    createQueryBuilder: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let dataSource: { transaction: jest.Mock };
  let workRecords: { createRecord: jest.Mock; assertThemeAvailable: jest.Mock };
  let service: WorkRecordTodosService;

  beforeEach(() => {
    queryBuilder = createQueryBuilder();
    repository = {
      createQueryBuilder: jest.fn(() => queryBuilder),
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 5, ...value })),
      findOne: jest.fn(),
      update: jest.fn().mockResolvedValue(undefined),
    };
    dataSource = {
      transaction: jest.fn(async (work) =>
        work({ getRepository: () => repository }),
      ),
    };
    workRecords = {
      createRecord: jest.fn(),
      assertThemeAvailable: jest.fn(async (_user, themeId) => Number(themeId)),
    };
    service = new WorkRecordTodosService(
      repository as unknown as Repository<WorkRecordTodo>,
      dataSource as unknown as DataSource,
      workRecords as unknown as WorkRecordsService,
    );
  });

  describe('create', () => {
    it('appends the todo after the current maximum sort number for the user', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ max: 7, min: 2 });
      queryBuilder.getOne.mockResolvedValue(todoFixture({ id: 5 }));

      await service.create(10, { title: '  Plan sprint  ' });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: 10,
          title: 'Plan sprint',
          is_pinned: false,
          sort_no: 8,
        }),
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'todo.deleted_at IS NULL',
      );
    });

    it('rejects blank titles and titles over 200 characters', async () => {
      await expect(service.create(10, { title: '   ' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      await expect(
        service.create(10, { title: 'a'.repeat(201) }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('rejects creation when the user already has the maximum open todos', async () => {
      queryBuilder.getCount.mockResolvedValue(MAX_OPEN_TODOS);

      await expect(
        service.create(10, { title: 'One too many' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('validates the theme through the work record service', async () => {
      queryBuilder.getOne.mockResolvedValue(todoFixture({ id: 5 }));

      await service.create(10, { title: 'Themed', themeId: 3 });

      expect(workRecords.assertThemeAvailable).toHaveBeenCalledWith(10, 3);
      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ theme_id: 3 }),
      );
    });
  });

  describe('update', () => {
    it('pins a todo above the current minimum sort number', async () => {
      const todo = todoFixture({ id: 2, sort_no: 4 });
      repository.findOne.mockResolvedValue(todo);
      queryBuilder.getRawOne.mockResolvedValue({ max: 6, min: 1 });
      queryBuilder.getOne.mockResolvedValue(todo);

      await service.update(10, 2, { title: 'Write report', isPinned: true });

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ is_pinned: true, sort_no: 0 }),
      );
    });

    it('moves an unpinned todo to the end of the list', async () => {
      const todo = todoFixture({ id: 2, is_pinned: true, sort_no: -3 });
      repository.findOne.mockResolvedValue(todo);
      queryBuilder.getRawOne.mockResolvedValue({ max: 6, min: -3 });
      queryBuilder.getOne.mockResolvedValue(todo);

      await service.update(10, 2, { title: 'Write report', isPinned: false });

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ is_pinned: false, sort_no: 7 }),
      );
    });

    it('keeps sort order when the pinned flag is unchanged', async () => {
      const todo = todoFixture({ id: 2, sort_no: 4 });
      repository.findOne.mockResolvedValue(todo);
      queryBuilder.getOne.mockResolvedValue(todo);

      await service.update(10, 2, { title: 'Renamed', isPinned: false });

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Renamed', sort_no: 4 }),
      );
    });

    it('clears the theme when themeId is null and keeps it when omitted', async () => {
      const todo = todoFixture({ id: 2, theme_id: 3 });
      repository.findOne.mockResolvedValue(todo);
      queryBuilder.getOne.mockResolvedValue(todo);

      await service.update(10, 2, { title: 'Keep theme' });
      expect(todo.theme_id).toBe(3);

      await service.update(10, 2, { title: 'Clear theme', themeId: null });
      expect(todo.theme_id).toBeNull();
    });

    it("does not touch another user's todo", async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(
        service.update(11, 2, { title: 'Nope' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 2, user_id: 11 }),
        }),
      );
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('reorder', () => {
    const openTodos = () => [
      todoFixture({ id: 1 }),
      todoFixture({ id: 2 }),
      todoFixture({ id: 3 }),
    ];

    it('rewrites sort numbers by array index when ids match the open todos', async () => {
      queryBuilder.getMany.mockResolvedValue(openTodos());

      await service.reorder(10, { ids: [3, 1, 2] });

      expect(repository.update).toHaveBeenCalledTimes(3);
      expect(repository.update).toHaveBeenNthCalledWith(
        1,
        { id: 3, user_id: 10 },
        expect.objectContaining({ sort_no: 0 }),
      );
      expect(repository.update).toHaveBeenNthCalledWith(
        3,
        { id: 2, user_id: 10 },
        expect.objectContaining({ sort_no: 2 }),
      );
    });

    it.each([
      ['a missing id', [1, 2]],
      ['an unknown id', [1, 2, 9]],
      ['an extra id', [1, 2, 3, 4]],
    ])('rejects %s', async (_label, ids) => {
      queryBuilder.getMany.mockResolvedValue(openTodos());

      await expect(service.reorder(10, { ids })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects duplicate ids and non-array payloads', async () => {
      await expect(
        service.reorder(10, { ids: [1, 1] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      await expect(
        service.reorder(10, { ids: 'x' as unknown as number[] }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('complete', () => {
    const recordDetail = {
      id: 88,
      recordDate: '2026-12-01',
      title: 'Write report',
    };

    it('creates a record inside the transaction and marks the todo completed', async () => {
      queryBuilder.getOne.mockResolvedValue(todoFixture({ id: 4, theme_id: 3 }));
      workRecords.createRecord.mockResolvedValue(recordDetail);

      const result = await service.complete(10, 4, {
        recordDate: '2026-12-01',
      });

      expect(queryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
      expect(workRecords.createRecord).toHaveBeenCalledWith(
        10,
        { recordDate: '2026-12-01', title: 'Write report', themeId: 3 },
        expect.objectContaining({ getRepository: expect.any(Function) }),
      );
      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          record_id: 88,
          completed_at: expect.any(Date),
        }),
      );
      expect(result).toEqual({ todoId: 4, record: recordDetail });
    });

    it('lets the work record service pick a theme when the todo has none', async () => {
      queryBuilder.getOne.mockResolvedValue(todoFixture({ id: 4 }));
      workRecords.createRecord.mockResolvedValue(recordDetail);

      await service.complete(10, 4, { recordDate: '2026-12-01' });

      expect(workRecords.createRecord).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ themeId: undefined }),
        expect.anything(),
      );
    });

    it('rejects completing a todo twice', async () => {
      queryBuilder.getOne.mockResolvedValue(
        todoFixture({ id: 4, completed_at: new Date() }),
      );

      await expect(
        service.complete(10, 4, { recordDate: '2026-12-01' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(workRecords.createRecord).not.toHaveBeenCalled();
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('returns not found for missing, deleted or foreign todos', async () => {
      queryBuilder.getOne.mockResolvedValue(null);

      await expect(
        service.complete(10, 4, { recordDate: '2026-12-01' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(workRecords.createRecord).not.toHaveBeenCalled();
    });

    it('propagates record creation failures without marking the todo completed', async () => {
      queryBuilder.getOne.mockResolvedValue(todoFixture({ id: 4 }));
      workRecords.createRecord.mockRejectedValue(
        new BadRequestException('recordDate must be a valid date'),
      );

      await expect(
        service.complete(10, 4, { recordDate: 'bad' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.save).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('soft deletes an open todo', async () => {
      repository.findOne.mockResolvedValue(todoFixture({ id: 6 }));

      const result = await service.remove(10, 6);

      expect(repository.save).toHaveBeenCalledWith(
        expect.objectContaining({ id: 6, deleted_at: expect.any(Date) }),
      );
      expect(result.id).toBe(6);
    });
  });
});
