import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from "typeorm";
import { ProjectStatus } from "./project-status.entity";
import { ProjectStatusConfiguration } from "./project-status-configuration.entity";
import { User } from "./user.entity";

@Entity()
export class Project {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: "userId" })
  user!: User;

  @Column()
  userId!: string;

  @Column()
  name!: string;

  @Column({ nullable: true })
  description?: string;

  @ManyToOne(() => ProjectStatus, { nullable: false })
  @JoinColumn({ name: "projectStatusId" })
  projectStatus!: ProjectStatus;

  @Column()
  projectStatusId!: string;

  // When the project was archived (soft-archive), or NULL while active. Keeps
  // the project and its history intact and lets archiving be reversed.
  @Column({ type: "timestamp", nullable: true })
  archivedAt?: Date | null;

  // The statuses available to this project (its configured set). Inverse side
  // of ProjectStatusConfiguration.project — relation only, no schema change.
  @OneToMany(() => ProjectStatusConfiguration, (config) => config.project)
  statusConfigurations!: ProjectStatusConfiguration[];
}
