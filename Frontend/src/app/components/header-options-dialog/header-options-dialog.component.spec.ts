import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';

import { HeaderOptionsDialogComponent } from './header-options-dialog.component';

describe('HeaderOptionsDialogComponent', () => {
  let component: HeaderOptionsDialogComponent;
  let fixture: ComponentFixture<HeaderOptionsDialogComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [HeaderOptionsDialogComponent],
      providers: [
        provideRouter([]),
        { provide: MatDialogRef, useValue: { close: vi.fn() } },
        { provide: MAT_DIALOG_DATA, useValue: { round: 1, name: 'x', isWin: true, score: 0, roundsWon: 0, isGuestRun: true } },
      ],
    });
    fixture = TestBed.createComponent(HeaderOptionsDialogComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
