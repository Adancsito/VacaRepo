import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MonitorCaja } from './monitor-caja';

describe('MonitorCaja', () => {
  let component: MonitorCaja;
  let fixture: ComponentFixture<MonitorCaja>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MonitorCaja]
    })
    .compileComponents();

    fixture = TestBed.createComponent(MonitorCaja);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
