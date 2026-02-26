import { Component } from '@angular/core';
import { RouterModule } from '@angular/router'; // <-- Importar

@Component({
  selector: 'app-monitor-caja',
  standalone: true,
  imports: [RouterModule], // <-- Agregar a imports
  templateUrl: './monitor-caja.html',
  styleUrl: './monitor-caja.scss'
})
export class MonitorCajaComponent {

}