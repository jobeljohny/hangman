import { Component, inject } from '@angular/core';
import { ToastService } from '../../services/toast.service';
import { AdminApiService } from '../../services/admin-api.service';

@Component({
    selector: 'app-admin-tools',
    templateUrl: './admin-tools.component.html',
    styleUrl: './admin-tools.component.scss',
})
export class AdminToolsComponent {
  private toast = inject(ToastService);
  private api = inject(AdminApiService);

  resetStats() {
    this.api.resetStatistics().subscribe({
      next: (res) => {
        this.toast.success('reset successfull');
      },
      error: (err) => {
        console.error(err);
        this.toast.error('something went wrong');
      },
    });
  }
  removeUser(user: string) {
    const username = user.trim();
    if (!username) return;
    this.api.removeUser(username).subscribe({
      next: () => {
        this.toast.success('User removed succesfully');
      },
      error: (err) => {
        const code = err?.error?.error;
        if (code === 'USER_NOT_FOUND') this.toast.warning(`No user named "${username}"`);
        else if (code === 'CANNOT_DELETE_SELF') this.toast.warning('You cannot delete your own account here');
        else {
          console.error(err);
          this.toast.error('something went wrong');
        }
      },
    });
  }
}
