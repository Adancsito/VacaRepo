import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Supremo } from './supremo';

describe('Supremo', () => {
  let component: Supremo;
  let fixture: ComponentFixture<Supremo>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Supremo]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Supremo);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
