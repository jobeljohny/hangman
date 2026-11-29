import { LucideChartNoAxesColumn, LucideHouse, LucideShieldUser, LucideTrophy } from '@lucide/angular';
import { Component, inject } from '@angular/core';
import { MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-header-options-dialog',
  templateUrl: './header-options-dialog.component.html',
  styleUrl: './header-options-dialog.component.scss',
  imports: [LucideChartNoAxesColumn, LucideHouse, LucideShieldUser, LucideTrophy],
})
export class HeaderOptionsDialogComponent {
  private readonly router = inject(Router);
  private readonly dialogRef = inject<MatDialogRef<HeaderOptionsDialogComponent>>(MatDialogRef);
  protected readonly role = inject(AuthService).role;

  optionClicked(route: string) {
    this.router.navigateByUrl(route);
    this.dialogRef.close();
  }
}
