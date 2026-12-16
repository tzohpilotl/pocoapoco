import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { ProjectStatus } from "../entities/project-status.entity";

@Injectable()
export class ProjectStatusesService {
  constructor(
    @InjectRepository(ProjectStatus)
    private readonly statuses: Repository<ProjectStatus>,
  ) {}

  // The overall Project Status catalog, for populating a status picker when
  // creating a project. Ordered by its pipeline position (name breaks ties) —
  // see DESIGN.org, Data Model.
  findAll(): Promise<ProjectStatus[]> {
    return this.statuses.find({ order: { position: "ASC", name: "ASC" } });
  }
}
