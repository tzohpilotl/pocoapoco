import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUUID,
  MinLength,
} from "class-validator";

export class CreateProjectDto {
  @IsString()
  @MinLength(1)
  name!: string;

  @IsOptional()
  @IsString()
  description?: string;

  // The statuses available to this project: 1..5 unique ids from the overall
  // Project Status catalog (see DESIGN.org, "Configurable status sets per
  // project"), chosen at creation time. Stored as ProjectStatusConfiguration
  // rows; the project's initial current status is the first of these.
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsUUID("all", { each: true })
  projectStatusIds!: string[];
}
