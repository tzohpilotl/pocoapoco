import { MigrationInterface, QueryRunner } from "typeorm";

// The overall Project Status catalog. Lives in a migration (not only in
// src/seed.ts) because the production image ships just the compiled dist/ with
// no ts-node, so the seed script can't run there — and without any statuses the
// create-project form has nothing to offer. Idempotent: inserts only the names
// that are missing, so it's safe on a DB that was already seeded by hand.
const STATUS_NAMES = ["no response", "first contact", "interviewed", "offer", "rejected"];

export class SeedProjectStatuses1794400000000 implements MigrationInterface {
    name = 'SeedProjectStatuses1794400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        for (const name of STATUS_NAMES) {
            await queryRunner.query(
                `INSERT INTO "project_status" ("name") SELECT $1::varchar WHERE NOT EXISTS (SELECT 1 FROM "project_status" WHERE "name" = $1::varchar)`,
                [name],
            );
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Only remove catalog rows nothing refers to, so a rollback can't fail on FKs.
        await queryRunner.query(
            `DELETE FROM "project_status" WHERE "name" = ANY($1) AND "id" NOT IN (SELECT "projectStatusId" FROM "project") AND "id" NOT IN (SELECT "projectStatusId" FROM "project_status_configuration") AND "id" NOT IN (SELECT "projectStatusId" FROM "project_status_log")`,
            [STATUS_NAMES],
        );
    }
}
