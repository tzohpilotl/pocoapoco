import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from "typeorm";
import { Project } from "./project.entity";
import { ProjectStatus } from "./project-status.entity";

@Entity()
export class ProjectStatusConfiguration {
  @PrimaryColumn()
  projectId!: string;

  @ManyToOne(() => Project, (project) => project.statusConfigurations, { nullable: false })
  @JoinColumn({ name: "projectId" })
  project!: Project;

  @PrimaryColumn()
  projectStatusId!: string;

  @ManyToOne(() => ProjectStatus, { nullable: false })
  @JoinColumn({ name: "projectStatusId" })
  projectStatus!: ProjectStatus;

  // 0-based position of this status within the project's pipeline — the order
  // the user arranged the available statuses in (see DESIGN.org, "Configurable
  // status sets per project"). availableStatuses is sorted by this.
  @Column({ type: "int", default: 0 })
  position!: number;
}
