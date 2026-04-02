import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DevMaestroPrinters } from './dev-maestro-printers';

describe('DevMaestroPrinters', () => {
  let component: DevMaestroPrinters;
  let fixture: ComponentFixture<DevMaestroPrinters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DevMaestroPrinters]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DevMaestroPrinters);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
