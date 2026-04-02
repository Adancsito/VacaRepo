import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DevMaestro } from './dev-maestro';

describe('DevMaestro', () => {
  let component: DevMaestro;
  let fixture: ComponentFixture<DevMaestro>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DevMaestro]
    })
    .compileComponents();

    fixture = TestBed.createComponent(DevMaestro);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
