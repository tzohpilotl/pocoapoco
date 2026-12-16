import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class ProjectStatus {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column()
  name!: string;

  // 0-based position in the catalog's pipeline order ("CV sent" first, ...
  // "rejected" last). The catalog is listed (and the create form offers it) in
  // this order.
  @Column({ type: "int", default: 0 })
  position!: number;
}
