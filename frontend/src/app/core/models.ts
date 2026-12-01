/**
 * Tipos del contrato REST (`docs/api/openapi.yaml`). Los nombres y la forma
 * de los cuerpos coinciden con `components/schemas`.
 */

export interface User {
  readonly id: string;
  readonly email: string;
  readonly isAdmin: boolean;
  readonly mustChangePassword: boolean;
}

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly dueDate: string | null;
  readonly weight: number;
  readonly completedAt: string | null;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface TodayView {
  readonly date: string;
  readonly tasks: readonly Task[];
  readonly hasMore: boolean;
}

export interface TaskPage {
  readonly items: readonly Task[];
  readonly nextCursor: string | null;
}

export interface AccountSummary {
  readonly id: string;
  readonly email: string;
  readonly locked: boolean;
  readonly mustChangePassword: boolean;
}

export interface ResetPasswordResponse {
  readonly temporaryPassword: string;
}

export interface FieldError {
  readonly field: string;
  readonly message: string;
}

/** Envoltorio de error uniforme del contrato: `{ code, message, fieldErrors? }`. */
export interface ApiErrorBody {
  readonly code: string;
  readonly message: string;
  readonly fieldErrors?: readonly FieldError[];
}

export type TaskSort = 'dueDate' | 'weight';

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export interface ChangePasswordRequest {
  readonly currentPassword?: string;
  readonly newPassword: string;
}

export interface TaskInput {
  readonly title: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}

export interface TaskPatch {
  readonly title?: string;
  readonly dueDate?: string | null;
  readonly weight?: number;
}
