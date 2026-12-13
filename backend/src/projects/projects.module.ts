import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Project } from "../entities/project.entity";
import { ProjectStatus } from "../entities/project-status.entity";
import { ProjectStatusConfiguration } from "../entities/project-status-configuration.entity";
import { ProjectStatusLog } from "../entities/project-status-log.entity";
import { ProjectsController } from "./projects.controller";
import { ProjectsService } from "./projects.service";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Project,
      ProjectStatusLog,
      ProjectStatus,
      ProjectStatusConfiguration,
    ]),
  ],
  controllers: [ProjectsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
