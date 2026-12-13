import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProjectArchivedAt1794365721695 implements MigrationInterface {
    name = 'AddProjectArchivedAt1794365721695'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project" ADD "archivedAt" TIMESTAMP`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project" DROP COLUMN "archivedAt"`);
    }

}
