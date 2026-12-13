import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStatusConfigPosition1794360708400 implements MigrationInterface {
    name = 'AddStatusConfigPosition1794360708400'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project_status_configuration" ADD "position" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project_status_configuration" DROP COLUMN "position"`);
    }

}
