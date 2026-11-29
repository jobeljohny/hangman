import { ComponentFixture, TestBed } from '@angular/core/testing';

import { KeyStates } from '../../Classes/key-states';
import { VirtualKeypadComponent } from './virtual-keypad.component';

describe('VirtualKeypadComponent', () => {
  let component: VirtualKeypadComponent;
  let fixture: ComponentFixture<VirtualKeypadComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
    imports: [VirtualKeypadComponent]
});
    fixture = TestBed.createComponent(VirtualKeypadComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('keyStates', new KeyStates());
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
