import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Not, Repository } from "typeorm";
import { Project } from "../entities/project.entity";
import { ProjectStatus } from "../entities/project-status.entity";
import { ProjectStatusConfiguration } from "../entities/project-status-configuration.entity";
import { ProjectStatusLog } from "../entities/project-status-log.entity";
import { CreateProjectDto } from "./dto/create-project.dto";
import { UpdateProjectStatusDto } from "./dto/update-project-status.dto";

// The shape the list view consumes: a project plus the statuses configured as
// available to it (its set), its single current status, and which of its
// statuses it has already visited (so the UI can style those pills).
export interface ProjectListItem {
  id: string;
  name: string;
  description?: string;
  projectStatusId: string;
  projectStatus: ProjectStatus;
  availableStatuses: ProjectStatus[];
  // Ids of statuses the project has been in: every status recorded in its
  // Project Status Log, plus its current status.
  visitedStatusIds: string[];
}

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projects: Repository<Project>,
    @InjectRepository(ProjectStatusLog)
    private readonly projectStatusLogs: Repository<ProjectStatusLog>,
    @InjectRepository(ProjectStatus)
    private readonly statuses: Repository<ProjectStatus>,
    @InjectRepository(ProjectStatusConfiguration)
    private readonly statusConfigurations: Repository<ProjectStatusConfiguration>,
  ) {}

  // Lists the user's active projects by default, or their archived ones when
  // archived=true (soft-archive, keyed on archivedAt). Loads the current status
  // and the configured set (each with its status name) so each row can render
  // both without a follow-up request per row.
  async findAllForUser(userId: string, archived = false): Promise<ProjectListItem[]> {
    const projects = await this.projects.find({
      where: { userId, archivedAt: archived ? Not(IsNull()) : IsNull() },
      relations: { projectStatus: true, statusConfigurations: { projectStatus: true } },
    });
    return this.toListItems(projects);
  }

  // Create a project with its configured status set. The set is validated to
  // 1..6 unique ids by the DTO; here we reject ids not in the catalog, persist
  // the project (its initial current status is the first id), then write one
  // ProjectStatusConfiguration row per status.
  async create(userId: string, dto: CreateProjectDto): Promise<ProjectListItem> {
    await this.requireCatalogStatuses(dto.projectStatusIds);

    const project = await this.projects.save(
      this.projects.create({
        userId,
        name: dto.name,
        description: dto.description,
        projectStatusId: dto.projectStatusIds[0],
      }),
    );

    await this.statusConfigurations.save(
      dto.projectStatusIds.map((projectStatusId, position) =>
        this.statusConfigurations.create({ projectId: project.id, projectStatusId, position }),
      ),
    );

    // Record the project entering its initial status, so the status history
    // (and the "visited" styling) includes the starting status even before any
    // explicit change — same log a PATCH /status write would produce.
    await this.projectStatusLogs.save(
      this.projectStatusLogs.create({
        projectId: project.id,
        projectStatusId: dto.projectStatusIds[0],
      }),
    );

    const [created] = await this.findOneForUser(userId, project.id);
    return created;
  }

  async updateStatus(
    userId: string,
    projectId: string,
    dto: UpdateProjectStatusDto,
  ): Promise<Project> {
    const project = await this.requireOwnedProject(userId, projectId);

    project.projectStatusId = dto.projectStatusId;
    await this.projects.save(project);

    await this.projectStatusLogs.save(
      this.projectStatusLogs.create({
        projectId,
        projectStatusId: dto.projectStatusId,
        notes: dto.notes,
      }),
    );

    return project;
  }

  // Soft-archive / restore: stamps or clears archivedAt. Ownership-scoped.
  async setArchived(userId: string, projectId: string, archived: boolean): Promise<Project> {
    const project = await this.requireOwnedProject(userId, projectId);
    project.archivedAt = archived ? new Date() : null;
    return this.projects.save(project);
  }

  // Hard-delete a project and everything hanging off it. The log and
  // configuration rows reference the project by FK, so they go first.
  // Ownership-scoped: another user's project is a 404, same as the other writes.
  async remove(userId: string, projectId: string): Promise<void> {
    await this.requireOwnedProject(userId, projectId);
    await this.projectStatusLogs.delete({ projectId });
    await this.statusConfigurations.delete({ projectId });
    await this.projects.delete({ id: projectId, userId });
  }

  private async findOneForUser(userId: string, projectId: string): Promise<ProjectListItem[]> {
    const project = await this.projects.findOne({
      where: { id: projectId, userId },
      relations: { projectStatus: true, statusConfigurations: { projectStatus: true } },
    });
    return project ? this.toListItems([project]) : [];
  }

  // Map projects to list items, resolving each project's visited statuses from
  // the Project Status Log in a single batched query (rather than per project).
  private async toListItems(projects: Project[]): Promise<ProjectListItem[]> {
    const projectIds = projects.map((project) => project.id);
    const logs = projectIds.length
      ? await this.projectStatusLogs.find({ where: { projectId: In(projectIds) } })
      : [];

    const visitedByProject = new Map<string, Set<string>>();
    for (const log of logs) {
      let set = visitedByProject.get(log.projectId);
      if (!set) {
        set = new Set<string>();
        visitedByProject.set(log.projectId, set);
      }
      set.add(log.projectStatusId);
    }

    return projects.map((project) => this.toListItem(project, visitedByProject.get(project.id)));
  }

  // Available statuses are ordered by their configured position (the pipeline
  // order the user arranged at creation; see DESIGN.org, "Configurable status
  // sets per project"). visitedStatusIds lists statuses the project has been in
  // — logged statuses plus the current one (current first).
  private toListItem(project: Project, visitedFromLog?: Set<string>): ProjectListItem {
    const visited = new Set<string>([project.projectStatusId]);
    for (const id of visitedFromLog ?? []) {
      visited.add(id);
    }
    return {
      id: project.id,
      name: project.name,
      description: project.description,
      projectStatusId: project.projectStatusId,
      projectStatus: project.projectStatus,
      availableStatuses: (project.statusConfigurations ?? [])
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((config) => config.projectStatus),
      visitedStatusIds: [...visited],
    };
  }

  private async requireCatalogStatuses(projectStatusIds: string[]): Promise<void> {
    const found = await this.statuses.findBy({ id: In(projectStatusIds) });
    if (found.length !== projectStatusIds.length) {
      throw new BadRequestException("One or more statuses do not exist in the catalog");
    }
  }

  private async requireOwnedProject(userId: string, projectId: string): Promise<Project> {
    const project = await this.projects.findOne({ where: { id: projectId, userId } });
    if (!project) {
      throw new NotFoundException(`Project ${projectId} not found`);
    }
    return project;
  }
}
