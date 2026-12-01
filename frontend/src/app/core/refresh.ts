import { Service, computed, signal } from '@angular/core';
import type { Task } from './models';

export const REFRESH_VERSION_MESSAGE =
  'Esta tarea cambio en otro dispositivo. Refresca para ver los ultimos cambios.';
export const REFRESH_MISSING_MESSAGE =
  'La tarea ya no esta disponible en otro dispositivo. Refresca la vista.';

/**
 * Aviso de refresco por version (ADR-0004 / S-28).
 *
 * Ultima escritura gana: el cliente nunca bloquea una escritura por version.
 * Compara la version recibida con la que tenia para detectar que otro
 * dispositivo escribio y mostrar el aviso de refresco.
 */
@Service()
export class RefreshNotice {
  private readonly versions = new Map<string, number>();
  private readonly messageSignal = signal<string | null>(null);

  readonly message = computed(() => this.messageSignal());

  /** Registra una lista recibida y avisa si alguna tarea cambio de version. */
  observe(tasks: readonly Task[]): void {
    let changed = false;
    for (const task of tasks) {
      const known = this.versions.get(task.id);
      if (known !== undefined && known !== task.version) {
        changed = true;
      }
      this.versions.set(task.id, task.version);
    }
    if (changed) {
      this.notifyVersion();
    }
  }

  /** Version conocida antes de una escritura, para detectar saltos ajenos. */
  knownVersion(id: string): number | undefined {
    return this.versions.get(id);
  }

  /**
   * Confirma una escritura. Se espera `base + 1` si no hubo otra escritura;
   * un salto mayor indica que otro dispositivo escribio entretanto.
   */
  confirmWrite(task: Task, baseVersion: number | undefined): void {
    if (baseVersion !== undefined && task.version > baseVersion + 1) {
      this.notifyVersion();
    }
    this.versions.set(task.id, task.version);
  }

  notifyVersion(): void {
    this.messageSignal.set(REFRESH_VERSION_MESSAGE);
  }

  notifyMissing(): void {
    this.messageSignal.set(REFRESH_MISSING_MESSAGE);
  }

  dismiss(): void {
    this.messageSignal.set(null);
  }

  reset(): void {
    this.versions.clear();
    this.messageSignal.set(null);
  }
}
