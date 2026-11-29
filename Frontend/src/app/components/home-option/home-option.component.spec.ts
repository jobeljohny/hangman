import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { HomeOptionComponent } from './home-option.component';

describe('HomeOptionComponent', () => {
  let component: HomeOptionComponent;
  let fixture: ComponentFixture<HomeOptionComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [HomeOptionComponent],
      providers: [provideRouter([])],
    });
    fixture = TestBed.createComponent(HomeOptionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
