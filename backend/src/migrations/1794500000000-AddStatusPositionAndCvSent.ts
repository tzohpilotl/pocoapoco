import { MigrationInterface, QueryRunner } from "typeorm";

// Gives the Project Status catalog an explicit pipeline order (a `position`
// column) and adds the "CV sent" status at the top of it, ahead of
// "first contact". Idempotent on the data side: "CV sent" is only inserted if
// missing, and positions are (re)assigned by name.
const STATUS_NAMES = ["CV sent", "no response", "first contact", "interviewed", "offer", "rejected"];

export class AddStatusPositionAndCvSent1794500000000 implements MigrationInterface {
    name = 'AddStatusPositionAndCvSent1794500000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "project_status" ADD "position" integer NOT NULL DEFAULT '0'`);
        for (const [position, name] of STATUS_NAMES.entries()) {
            await queryRunner.query(
                `INSERT INTO "project_status" ("name", "position") SELECT $1::varchar, $2::int WHERE NOT EXISTS (SELECT 1 FROM "project_status" WHERE "name" = $1::varchar)`,
                [name, position],
            );
            await queryRunner.query(`UPDATE "project_status" SET "position" = $2::int WHERE "name" = $1::varchar`, [name, position]);
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Only remove "CV sent" if nothing refers to it, so a rollback can't fail on FKs.
        await queryRunner.query(
            `DELETE FROM "project_status" WHERE "name" = 'CV sent' AND "id" NOT IN (SELECT "projectStatusId" FROM "project") AND "id" NOT IN (SELECT "projectStatusId" FROM "project_status_configuration") AND "id" NOT IN (SELECT "projectStatusId" FROM "project_status_log")`,
        );
        await queryRunner.query(`ALTER TABLE "project_status" DROP COLUMN "position"`);
    }
}
