import type {
  userRoleEnum,
  areaStatusEnum,
  novedadTipoEnum,
  agendaTipoEnum,
  agendaEstadoEnum,
  taskStatusEnum,
  taskPriorityEnum,
  eventVisibilityEnum,
} from "@/db/schema/enums";

export type UserRole = (typeof userRoleEnum.enumValues)[number];
export type AreaStatus = (typeof areaStatusEnum.enumValues)[number];
export type NovedadTipo = (typeof novedadTipoEnum.enumValues)[number];
export type AgendaTipo = (typeof agendaTipoEnum.enumValues)[number];
export type AgendaEstado = (typeof agendaEstadoEnum.enumValues)[number];
export type TaskStatus = (typeof taskStatusEnum.enumValues)[number];
export type TaskPriority = (typeof taskPriorityEnum.enumValues)[number];
export type EventVisibility = (typeof eventVisibilityEnum.enumValues)[number];

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string | null;
  roles: {
    role: UserRole;
    areaId?: string | null;
  }[];
};
