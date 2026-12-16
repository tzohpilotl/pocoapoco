import { Test } from "@nestjs/testing";
import { getRepositoryToken } from "@nestjs/typeorm";
import { In, IsNull, Not } from "typeorm";
import { Project } from "../entities/project.entity";
import { ProjectStatus } from "../entities/project-status.entity";
import { ProjectStatusConfiguration } from "../entities/project-status-configuration.entity";
import { ProjectStatusLog } from "../entities/project-status-log.entity";
import { ProjectsService } from "./projects.service";

describe("ProjectsService", () => {
  let service: ProjectsService;
  let projects: { find: jest.Mock; findOne: jest.Mock; create: jest.Mock; save: jest.Mock; delete: jest.Mock };
  let projectStatusLogs: { find: jest.Mock; create: jest.Mock; save: jest.Mock; delete: jest.Mock };
  let statuses: { findBy: jest.Mock };
  let statusConfigurations: { find: jest.Mock; delete: jest.Mock; create: jest.Mock; save: jest.Mock };

  beforeEach(async () => {
    projects = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((entity) => entity),
      save: jest.fn((entity) => Promise.resolve(entity)),
      delete: jest.fn(() => Promise.resolve({})),
    };
    projectStatusLogs = {
      delete: jest.fn(() => Promise.resolve({})),
      find: jest.fn().mockResolvedValue([]),
      create: jest.fn((entity) => entity),
      save: jest.fn((entity) => Promise.resolve(entity)),
    };
    statuses = { findBy: jest.fn() };
    statusConfigurations = {
      find: jest.fn(),
      delete: jest.fn(() => Promise.resolve({})),
      create: jest.fn((entity) => entity),
      save: jest.fn((entity) => Promise.resolve(entity)),
    };

    const module = await Test.createTestingModule({
      providers: [
        ProjectsService,
        { provide: getRepositoryToken(Project), useValue: projects },
        { provide: getRepositoryToken(ProjectStatusLog), useValue: projectStatusLogs },
        { provide: getRepositoryToken(ProjectStatus), useValue: statuses },
        { provide: getRepositoryToken(ProjectStatusConfiguration), useValue: statusConfigurations },
      ],
    }).compile();

    service = module.get(ProjectsService);
  });

  it("scopes findAllForUser to the given userId and maps the available set", async () => {
    const offer = { id: "s2", name: "offer" };
    const interviewed = { id: "s1", name: "interviewed" };
    projects.find.mockResolvedValue([
      {
        id: "p1",
        name: "Acme",
        description: "role",
        projectStatusId: "s1",
        projectStatus: interviewed,
        // Deliberately stored out of position order to prove the mapper sorts
        // by position (interviewed at 0, offer at 1), not by array/name order.
        statusConfigurations: [
          { projectStatus: offer, position: 1 },
          { projectStatus: interviewed, position: 0 },
        ],
      },
    ]);
    // The project's log shows it was once in "offer" (s2); it's currently in
    // "interviewed" (s1). Both count as visited.
    projectStatusLogs.find.mockResolvedValue([{ projectId: "p1", projectStatusId: "s2" }]);

    const result = await service.findAllForUser("user-1");

    // Default (active) list filters to projects with no archivedAt.
    expect(projects.find).toHaveBeenCalledWith({
      where: { userId: "user-1", archivedAt: IsNull() },
      relations: { projectStatus: true, statusConfigurations: { projectStatus: true } },
    });
    expect(projectStatusLogs.find).toHaveBeenCalledWith({ where: { projectId: In(["p1"]) } });
    expect(result).toEqual([
      {
        id: "p1",
        name: "Acme",
        description: "role",
        projectStatusId: "s1",
        projectStatus: interviewed,
        availableStatuses: [interviewed, offer],
        // Current status first, then the extra logged status.
        visitedStatusIds: ["s1", "s2"],
      },
    ]);
  });

  it("lists archived projects when archived=true", async () => {
    projects.find.mockResolvedValue([]);

    await service.findAllForUser("user-1", true);

    expect(projects.find).toHaveBeenCalledWith({
      where: { userId: "user-1", archivedAt: Not(IsNull()) },
      relations: { projectStatus: true, statusConfigurations: { projectStatus: true } },
    });
  });

  describe("setArchived", () => {
    it("throws when the project doesn't belong to the user", async () => {
      projects.findOne.mockResolvedValue(null);

      await expect(service.setArchived("user-1", "p1", true)).rejects.toThrow(
        "Project p1 not found",
      );
      expect(projects.save).not.toHaveBeenCalled();
    });

    it("stamps archivedAt when archiving", async () => {
      const project: any = { id: "p1", userId: "user-1", archivedAt: null };
      projects.findOne.mockResolvedValue(project);

      const result = await service.setArchived("user-1", "p1", true);

      expect(result.archivedAt).toBeInstanceOf(Date);
      expect(projects.save).toHaveBeenCalledWith(project);
    });

    it("clears archivedAt when unarchiving", async () => {
      const project: any = { id: "p1", userId: "user-1", archivedAt: new Date() };
      projects.findOne.mockResolvedValue(project);

      const result = await service.setArchived("user-1", "p1", false);

      expect(result.archivedAt).toBeNull();
      expect(projects.save).toHaveBeenCalledWith(project);
    });
  });

  it("creates a project with its configured set and first status as current", async () => {
    statuses.findBy.mockResolvedValue([
      { id: "s1", name: "interviewed" },
      { id: "s2", name: "offer" },
    ]);
    projects.save.mockResolvedValue({ id: "p9", userId: "user-1", projectStatusId: "s1" });
    projects.findOne.mockResolvedValue({
      id: "p9",
      name: "Acme",
      projectStatusId: "s1",
      projectStatus: { id: "s1", name: "interviewed" },
      statusConfigurations: [
        { projectStatus: { id: "s1", name: "interviewed" } },
        { projectStatus: { id: "s2", name: "offer" } },
      ],
    });

    const dto = { name: "Acme", projectStatusIds: ["s1", "s2"] };
    const result = await service.create("user-1", dto as any);

    // Initial current status is the first id in the set.
    expect(projects.create).toHaveBeenCalledWith({
      userId: "user-1",
      name: "Acme",
      description: undefined,
      projectStatusId: "s1",
    });
    // Position encodes the pipeline order from the request array.
    expect(statusConfigurations.save).toHaveBeenCalledWith([
      { projectId: "p9", projectStatusId: "s1", position: 0 },
      { projectId: "p9", projectStatusId: "s2", position: 1 },
    ]);
    // The initial status is logged, so it counts as visited from the start.
    expect(projectStatusLogs.save).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "p9", projectStatusId: "s1" }),
    );
    expect(result.availableStatuses.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(result.projectStatusId).toBe("s1");
    expect(result.visitedStatusIds).toEqual(["s1"]);
  });

  it("rejects creating a project with a status not in the catalog", async () => {
    // Only one of the two requested ids resolves to a catalog row.
    statuses.findBy.mockResolvedValue([{ id: "s1", name: "interviewed" }]);

    await expect(
      service.create("user-1", { name: "Acme", projectStatusIds: ["s1", "missing"] } as any),
    ).rejects.toThrow("One or more statuses do not exist");
    expect(projects.save).not.toHaveBeenCalled();
    expect(statusConfigurations.save).not.toHaveBeenCalled();
  });

  it("throws when updating status on a project that doesn't belong to the user", async () => {
    projects.findOne.mockResolvedValue(null);

    await expect(
      service.updateStatus("user-1", "project-1", { projectStatusId: "status-2" } as any),
    ).rejects.toThrow("Project project-1 not found");
  });

  it("updates status and writes a status log entry", async () => {
    projects.findOne.mockResolvedValue({ id: "project-1", userId: "user-1", projectStatusId: "status-1" });

    const dto = { projectStatusId: "status-2", notes: "moved to interview" };
    const result = await service.updateStatus("user-1", "project-1", dto as any);

    expect(result.projectStatusId).toBe("status-2");
    expect(projectStatusLogs.save).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: "project-1", projectStatusId: "status-2", notes: dto.notes }),
    );
  });

  it("deletes a project along with its log and configuration rows", async () => {
    projects.findOne.mockResolvedValue({ id: "project-1", userId: "user-1" });

    await service.remove("user-1", "project-1");

    expect(projectStatusLogs.delete).toHaveBeenCalledWith({ projectId: "project-1" });
    expect(statusConfigurations.delete).toHaveBeenCalledWith({ projectId: "project-1" });
    expect(projects.delete).toHaveBeenCalledWith({ id: "project-1", userId: "user-1" });
  });

  it("refuses to delete a project that doesn't belong to the user", async () => {
    projects.findOne.mockResolvedValue(null);

    await expect(service.remove("user-1", "project-1")).rejects.toThrow("Project project-1 not found");
    expect(projects.delete).not.toHaveBeenCalled();
    expect(projectStatusLogs.delete).not.toHaveBeenCalled();
  });
});
