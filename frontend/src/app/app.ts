import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { RefreshNotice } from './core/refresh';
import { SessionService } from './core/session';
import { SessionState } from './core/session-state';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  selector: 'app-root',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  private readonly sessionState = inject(SessionState);
  private readonly session = inject(SessionService);
  private readonly refresh = inject(RefreshNotice);
  private readonly router = inject(Router);

  readonly title = 'Habitude';
  readonly user = this.sessionState.user;
  readonly notice = this.refresh.message;

  async logout(): Promise<void> {
    await this.session.logout();
    this.refresh.reset();
    await this.router.navigateByUrl('/login');
  }

  dismissNotice(): void {
    this.refresh.dismiss();
  }
}
