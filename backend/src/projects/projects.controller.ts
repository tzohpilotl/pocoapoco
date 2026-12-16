import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { AuthenticatedGuard } from "../auth/authenticated.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import { User } from "../entities/user.entity";
import { CreateProjectDto } from "./dto/create-project.dto";
import { UpdateProjectStatusDto } from "./dto/update-project-status.dto";
import { ProjectsService } from "./projects.service";

@Controller("projects")
@UseGuards(AuthenticatedGuard)
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  findAll(@CurrentUser() user: User, @Query("archived") archived?: string) {
    return this.projects.findAllForUser(user.id, archived === "true");
  }

  @Post()
  create(@CurrentUser() user: User, @Body() dto: CreateProjectDto) {
    return this.projects.create(user.id, dto);
  }

  @Patch(":id/status")
  updateStatus(
    @CurrentUser() user: User,
    @Param("id") id: string,
    @Body() dto: UpdateProjectStatusDto,
  ) {
    return this.projects.updateStatus(user.id, id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(@CurrentUser() user: User, @Param("id") id: string) {
    return this.projects.remove(user.id, id);
  }

  @Patch(":id/archive")
  archive(@CurrentUser() user: User, @Param("id") id: string) {
    return this.projects.setArchived(user.id, id, true);
  }

  @Patch(":id/unarchive")
  unarchive(@CurrentUser() user: User, @Param("id") id: string) {
    return this.projects.setArchived(user.id, id, false);
  }
}
