import { Routes } from '@angular/router';
import { AdminPage } from './features/admin/admin-page';
import { ChangePasswordPage } from './features/auth/change-password-page';
import { LoginPage } from './features/auth/login-page';
import { RegisterPage } from './features/auth/register-page';
import { PendingPage } from './features/tasks/pending-page';
import { TaskFormPage } from './features/tasks/task-form-page';
import { TodayPage } from './features/today/today-page';
import {
  adminGuard,
  guestGuard,
  passwordChangeGuard,
  taskGuard,
} from './core/guards';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'today' },
  { path: 'login', component: LoginPage, canActivate: [guestGuard] },
  { path: 'register', component: RegisterPage, canActivate: [guestGuard] },
  {
    path: 'change-password',
    component: ChangePasswordPage,
    canActivate: [passwordChangeGuard],
  },
  { path: 'today', component: TodayPage, canActivate: [taskGuard] },
  { path: 'pending', component: PendingPage, canActivate: [taskGuard] },
  { path: 'tasks/new', component: TaskFormPage, canActivate: [taskGuard] },
  { path: 'tasks/:id/edit', component: TaskFormPage, canActivate: [taskGuard] },
  { path: 'admin', component: AdminPage, canActivate: [adminGuard] },
  { path: '**', redirectTo: 'today' },
];
