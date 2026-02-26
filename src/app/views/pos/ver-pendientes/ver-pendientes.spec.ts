import { ComponentFixture, TestBed } from '@angular/core/testing';

import { VerPendientes } from './ver-pendientes';

describe('VerPendientes', () => {
  let component: VerPendientes;
  let fixture: ComponentFixture<VerPendientes>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [VerPendientes]
    })
    .compileComponents();

    fixture = TestBed.createComponent(VerPendientes);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
