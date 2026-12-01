import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWorkRecordTodos1795392000000 implements MigrationInterface {
  name = 'AddWorkRecordTodos1795392000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE work_record_todo (
        id BIGSERIAL PRIMARY KEY,
        user_id BIGINT NOT NULL REFERENCES user_info(id) ON DELETE CASCADE,
        title VARCHAR(200) NOT NULL,
        theme_id BIGINT REFERENCES work_record_theme(id),
        is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
        sort_no INT NOT NULL DEFAULT 0,
        completed_at TIMESTAMPTZ,
        deleted_at TIMESTAMPTZ,
        record_id BIGINT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await queryRunner.query(
      'CREATE INDEX idx_work_record_todo_user_state ON work_record_todo(user_id, completed_at, deleted_at)',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE work_record_todo');
  }
}
