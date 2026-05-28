# DELIPOS™ — Plan de Pruebas del Sistema

**Sistema:** DELIPOS™ POS — Vaca Congelada  
**Versión:** 1.0 &nbsp;|&nbsp; **Fecha:** 26/05/2026  
**Empresa desarrolladora:** Zero Tecnologyes  
**Entorno de prueba:** Aplicación web / Electron Desktop — Sucursal Vaca Congelada

---

## PARTE 1 — PRUEBAS DE SISTEMA (SYS)

**Objetivo:** Validar el funcionamiento integral del sistema asegurando que todos los módulos interactúan correctamente y cumplen con las Historias de Usuario.

---

### MÓDULO 1: Autenticación e Ingreso al Sistema

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-001 | HU-01: Como empleado quiero iniciar sesión con mi Nombre y PIN para acceder al sistema | El sistema permite el acceso solo con credenciales válidas registradas en la sucursal | Funcional – Sistema | Iniciar sesión con credenciales válidas de un cajero registrado | Nombre: Manzana / PIN: 1234 / Sucursal: vaca-congelada | Redirige al módulo Comandas; nombre del empleado y sucursal visibles en el header | | | Captura de pantalla de la pantalla Comandas con nombre del usuario en el header | QA / Encargado de turno | | No | N/A |
| SYS-002 | HU-01 | El sistema rechaza el acceso si el DNI no está registrado | Negativa | Intentar iniciar sesión con un DNI que no existe en el sistema | DNI: 00000000 / PIN: cualquiera / Sucursal activa | Mensaje de error en pantalla; permanece en el login sin acceder | | | Captura del mensaje de error en la pantalla de login | QA | | No | N/A |
| SYS-003 | HU-01 | El sistema rechaza el acceso si el PIN es incorrecto | Negativa | Intentar iniciar sesión con DNI válido pero PIN equivocado | DNI: válido registrado / PIN: 0000 (incorrecto) | Mensaje de error; el usuario NO accede al sistema | | | Captura del error visible después del intento fallido | QA | | No | N/A |
| SYS-004 | HU-01: Como empleado quiero cerrar sesión de forma segura para proteger mi cuenta | Al confirmar el cierre de sesión, el sistema redirige al login y elimina la sesión activa | Funcional – Sistema | Usar el botón "Salir" del header y confirmar en el modal de cierre | Sesión activa de cualquier usuario | Modal de confirmación aparece; al confirmar → pantalla de login sin sesión activa | | | Captura del modal de cierre de sesión y luego captura de la pantalla de login | QA | | No | N/A |

---

### MÓDULO 2: Control de Acceso por Rol (Cajero vs. Supervisor)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-005 | HU-02: Como dueño quiero que solo los supervisores accedan al panel de administración | El botón "Panel Dueño" no aparece en el menú de un usuario cajero | Funcional – Sistema | Iniciar sesión como cajero y verificar que el nav no muestra la opción de administración | Usuario con rol: cajero (waiter) | El menú de navegación NO muestra "Panel Dueño"; la ruta /admin es inaccesible | | | Captura del header sin el botón "Panel Dueño" | QA | | No | N/A |
| SYS-006 | HU-02 | El supervisor puede acceder al Panel Dueño desde el menú de navegación | Funcional – Sistema | Iniciar sesión como supervisor y acceder al panel de administración | Usuario con rol: supervisor | Header muestra el botón "Panel Dueño"; al hacer clic carga el dashboard de administración | | | Captura del header con botón visible + captura del dashboard admin cargado | QA / Supervisor | | No | N/A |

---

### MÓDULO 3: Comandas — Creación y Envío de Pedidos

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-007 | HU-03: Como cajero quiero crear una comanda asignada a una mesa para registrar el pedido | El pedido queda registrado y aparece en la lista de comandas activas | Funcional – Sistema | Agregar producto al carrito, seleccionar tipo Mesa, elegir número de mesa y enviar comanda | Producto en carrito / Tipo: Mesa / Mesa: 5 | Toast verde "Pedido registrado — comanda enviada a cocina"; comanda visible en lista activa | | | Captura del toast de confirmación + captura de la comanda en lista de activas | Cajero / QA | | No | N/A |
| SYS-008 | HU-03: Como cajero quiero registrar pedidos para llevar con el nombre del cliente | Al enviar comanda para llevar con nombre, el pedido se registra con los datos del cliente | Funcional – Sistema | Agregar producto, seleccionar "Para Llevar", ingresar nombre del cliente y enviar | Producto / Tipo: Para Llevar / Cliente: "Juan Pérez" | Toast de confirmación; pedido visible con nombre del cliente en la lista de activas | | | Captura de la comanda activa mostrando el nombre del cliente | Cajero / QA | | No | N/A |
| SYS-009 | HU-03 | Sistema impide enviar comanda de tipo Mesa sin número de mesa seleccionado | Negativa | Intentar enviar comanda tipo Mesa sin seleccionar el número de mesa | Carrito con producto / Tipo: Mesa / Mesa: vacío | Toast amarillo "Selecciona un número de mesa"; el pedido NO se registra | | | Captura del toast de advertencia amarillo | QA | | No | N/A |
| SYS-010 | HU-03 | Sistema impide enviar una comanda con el carrito vacío | Negativa | Intentar enviar comanda sin agregar ningún producto | Carrito: vacío / cualquier tipo | Toast amarillo "El carrito está vacío"; el pedido NO se registra | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-011 | HU-03 | Sistema impide enviar comanda para llevar sin nombre del cliente | Negativa | Intentar enviar pedido tipo "Para Llevar" sin ingresar el nombre del cliente | Carrito con producto / Tipo: Para Llevar / Cliente: vacío | Toast amarillo "Ingresa el nombre del cliente"; el pedido NO se registra | | | Captura del toast de advertencia | QA | | No | N/A |

---

### MÓDULO 4: Comandas — Personalización de Productos (Variaciones y Sabores)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-012 | HU-04: Como cajero quiero seleccionar variaciones de un producto para ajustar el pedido del cliente | El producto con variación seleccionada se agrega al carrito con el precio correcto | Funcional – Sistema | Abrir modal de producto con variaciones, elegir una opción y confirmar | Producto con variaciones disponibles / Opción elegida: "Grande" | Producto en carrito con la variación y el precio correspondiente visibles | | | Captura del carrito mostrando el producto con su variación y precio | Cajero / QA | | No | N/A |
| SYS-013 | HU-04 | Sistema impide confirmar un producto con variaciones si no se selecciona ninguna opción | Negativa | Intentar confirmar producto con variaciones sin seleccionar opción | Producto con variaciones / sin opción seleccionada | Toast "Selecciona una opción antes de continuar" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-014 | HU-04: Como cajero quiero seleccionar múltiples sabores en productos combinados | El sistema permite seleccionar exactamente el número de sabores requerido por el producto | Funcional – Sistema | Seleccionar producto de 2 sabores, elegir exactamente 2 y confirmar | Producto con flavorCount: 2 / 2 sabores seleccionados | Producto agregado al carrito con los 2 sabores en la descripción del ítem | | | Captura del carrito mostrando los sabores seleccionados en la descripción | Cajero / QA | | No | N/A |
| SYS-015 | HU-04 | Sistema impide seleccionar más sabores que el límite permitido del producto | Negativa | Intentar seleccionar el tercer sabor en un producto con límite de 2 | Producto con flavorCount: 2 / intento de seleccionar 3er sabor | Toast "Máximo 2 sabores permitidos"; el tercer sabor NO se agrega | | | Captura del toast de advertencia con el número de límite | QA | | No | N/A |
| SYS-016 | HU-04 | Sistema impide confirmar un producto de sabores si no se completa el número exacto | Negativa | Intentar confirmar producto de 2 sabores con solo 1 seleccionado | Producto con flavorCount: 2 / solo 1 sabor seleccionado | Toast "Elige exactamente 2 sabores" | | | Captura del toast de advertencia | QA | | No | N/A |

---

### MÓDULO 5: Cobro de Pedidos

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-017 | HU-05: Como cajero quiero cobrar pedidos para cerrar la transacción y generar el ticket | Al cobrar, el pedido cambia a estado pagado y el sistema imprime el ticket | Funcional – Sistema | Seleccionar comanda activa, elegir Efectivo como método y procesar el pago | Comanda activa / Método: Efectivo | Toast verde "Pedido cobrado — ticket impreso (Efectivo)"; comanda pasa al historial | | | Captura del toast de confirmación + captura del historial con el pedido en estado pagado | Cajero / QA | | No | N/A |
| SYS-018 | HU-05 | El sistema registra correctamente los pagos con Yape/Plin | Funcional – Sistema | Cobrar comanda con método Yape/Plin | Comanda activa / Método: Yape/Plin | Toast de confirmación; historial muestra el método Yape/Plin | | | Captura del historial mostrando el método de pago correcto | Cajero / QA | | No | N/A | 
| SYS-019 | HU-05 | El sistema registra correctamente los pagos con Tarjeta | Funcional – Sistema | Cobrar comanda con método Tarjeta | Comanda activa / Método: Tarjeta | Toast de confirmación; historial muestra el método Tarjeta | | | Captura del historial con método Tarjeta | Cajero / QA | | No | N/A |
| SYS-020 | HU-05: Como cajero quiero reimprimir un ticket de un pedido ya cobrado | El sistema reimprime el ticket sin errores | Funcional – Sistema | En una comanda ya cobrada, usar la opción de reimprimir ticket | Pedido con estado pagado | Toast "Ticket reimpreso"; la impresora genera el comprobante nuevamente | | | Captura del toast de confirmación; foto del ticket físico (opcional) | Cajero / QA | | No | N/A |
| SYS-021 | HU-05: Como cajero quiero reimprimir la comanda de cocina cuando sea necesario | El sistema reenvía la comanda a la impresora de cocina | Funcional – Sistema | En una comanda activa, usar la opción de reimprimir comanda de cocina | Pedido activo (no cobrado) | Toast "Comanda reenviada a cocina" | | | Captura del toast de confirmación | Cajero / QA | | No | N/A |

---

### MÓDULO 6: Gestión de Comandas Activas

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-022 | HU-06: Como cajero quiero eliminar una comanda activa en caso de error o cancelación del cliente | La comanda desaparece de la lista activa tras confirmar la eliminación | Funcional – Sistema | Seleccionar una comanda activa y proceder a eliminarla | Comanda activa existente | Toast "Comanda eliminada"; la comanda ya no aparece en la lista de activas | | | Captura de la lista de comandas sin el pedido eliminado + toast visible | Cajero / QA | | No | N/A |
| SYS-023 | HU-06: Como cajero quiero editar un ítem del carrito antes de enviarlo | Al editar, el ítem se actualiza con las nuevas selecciones | Funcional – Sistema | Hacer clic en ítem del carrito, modificar variación o extras y confirmar | Ítem en carrito / nueva selección diferente a la original | El ítem del carrito se actualiza con las nuevas opciones y precio | | | Captura del carrito antes y después de la edición | Cajero / QA | | No | N/A |

---

### MÓDULO 7: Gestión de Turnos de Caja

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-024 | HU-07: Como cajero quiero abrir un turno de caja para habilitar las operaciones del día | El turno queda registrado con el monto inicial y la hora de apertura | Funcional – Sistema | Ingresar monto base y hacer clic en abrir turno | Monto inicial: S/ 50.00 | Toast "Caja abierta — turno iniciado"; panel de turno activo visible con monto y hora | | | Captura del panel de turno activo con monto inicial y hora de apertura | Cajero / Supervisor | | No | N/A |
| SYS-025 | HU-07 | Sistema impide abrir caja con monto base negativo | Negativa | Intentar abrir turno ingresando un monto inicial negativo | Monto inicial: -10 | Toast amarillo "El monto base no puede ser negativo"; el turno NO se abre | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-026 | HU-07: Como cajero quiero registrar ingresos de efectivo durante el turno para mantener el control del dinero | El ingreso se suma al efectivo esperado en el arqueo y queda registrado con motivo y monto | Funcional – Sistema | Registrar ingreso de efectivo con motivo durante un turno activo | Tipo: Ingreso / Monto: S/ 20.00 / Motivo: "Cambio de billete" | El movimiento aparece en el resumen del turno; el efectivo esperado aumenta | | | Captura del panel de turno mostrando el movimiento y el total actualizado | Cajero / QA | | No | N/A |
| SYS-027 | HU-07 | Sistema impide registrar movimiento sin ingresar el motivo | Negativa | Intentar guardar movimiento de caja con el campo motivo vacío | Monto: 20 / Motivo: vacío | Toast "Debes ingresar un motivo para este movimiento" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-028 | HU-07 | Sistema impide registrar movimiento con monto igual a cero o negativo | Negativa | Intentar registrar movimiento con monto 0 | Monto: 0 / Motivo: cualquiera | Toast "Ingresa un monto válido mayor a 0" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-029 | HU-07: Como cajero quiero registrar salidas de efectivo para llevar el control de gastos del turno | La salida se resta del efectivo esperado y queda registrada con motivo | Funcional – Sistema | Registrar salida de efectivo con motivo | Tipo: Salida / Monto: S/ 15.00 / Motivo: "Compra de insumos" | El movimiento de salida aparece en el resumen; el efectivo esperado disminuye | | | Captura del panel con la salida y el ajuste en el total | Cajero / QA | | No | N/A |
| SYS-030 | HU-07: Como cajero quiero cerrar el turno y hacer el arqueo para finalizar las operaciones del día | El sistema calcula la diferencia entre el efectivo esperado y el real, y guarda el arqueo | Funcional – Sistema | Con turno activo y ventas registradas, ingresar el efectivo contado y cerrar el turno | Efectivo en gaveta: S/ 120.00 (valor de prueba) | Toast "Turno cerrado — arqueo guardado correctamente"; turno aparece en historial | | | Captura del historial de turnos con el turno cerrado y los valores del arqueo | Cajero / Supervisor | | No | N/A |
| SYS-031 | HU-07 | Sistema impide cerrar el turno sin ingresar el efectivo físico en gaveta | Negativa | Intentar cerrar turno sin ingresar valor en el campo de efectivo en gaveta | Campo de efectivo: vacío o sin modificar | Toast "Ingresa cuánto dinero físico tienes en gaveta" | | | Captura del toast de advertencia | QA | | No | N/A |

---

### MÓDULO 8: Categorías del Menú

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-032 | HU-08: Como supervisor quiero crear categorías para organizar el menú del local | La categoría se guarda y aparece en la lista de categorías y en el POS | Funcional – Sistema | Desde el Panel Dueño → Categorías, crear una nueva categoría | Nombre: "Postres" | Toast "Categoría guardada correctamente"; "Postres" visible en la lista | | | Captura del listado de categorías con la nueva categoría | Supervisor / QA | | No | N/A |
| SYS-033 | HU-08 | Sistema impide guardar una categoría sin nombre | Negativa | Intentar guardar categoría con el campo nombre vacío | Nombre: vacío | Toast "El nombre es requerido"; la categoría NO se guarda | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-034 | HU-08: Como supervisor quiero ordenar las categorías para controlar cómo aparecen en el menú | El nuevo orden se guarda y se refleja en el POS de los cajeros | Funcional – Sistema | Usar las flechas de ordenamiento para cambiar posición de una categoría y guardar | Mínimo 2 categorías / acción: mover una hacia arriba o abajo | Toast "Orden guardado — el menú ya está actualizado"; el orden persiste al recargar | | | Captura del listado antes del cambio + captura después del cambio | Supervisor / QA | | No | N/A |
| SYS-035 | HU-08: Como supervisor quiero eliminar categorías que ya no están activas | La categoría eliminada desaparece del menú y del POS | Funcional – Sistema | Eliminar una categoría existente desde la lista | Categoría existente | Toast "Categoría eliminada"; desaparece de la lista | | | Captura de la lista sin la categoría eliminada | Supervisor / QA | | No | N/A |

---

### MÓDULO 9: Productos del Menú

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-036 | HU-09: Como supervisor quiero crear productos para el menú de la sucursal | El producto se guarda y aparece disponible en el catálogo y en el POS | Funcional – Sistema | Crear producto con nombre, precio y categoría desde el modal de producto | Nombre: "Helado Vainilla" / Precio: S/ 5.00 / Categoría: existente | Toast "Producto guardado correctamente"; producto visible en el catálogo y en el POS | | | Captura del catálogo con el nuevo producto + captura del POS con el producto disponible | Supervisor / QA | | No | N/A |
| SYS-037 | HU-09 | Sistema impide guardar producto sin nombre o sin categoría | Negativa | Intentar guardar producto con nombre vacío o sin categoría seleccionada | Nombre: vacío / Categoría: sin seleccionar | Toast "Nombre y Categoría son requeridos"; el producto NO se guarda | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-038 | HU-09: Como supervisor quiero asignar recetas a productos para descontar el stock automáticamente al vender | El producto guarda la receta y el inventario se actualiza al realizar ventas | Funcional – Sistema | En el modal de producto, elegir stock tipo "Receta", agregar ingredientes con sus cantidades y guardar | StockMode: recipe / Ingrediente: existente / Cantidad: 150g | Toast de confirmación; el producto tiene la receta guardada y accesible | | | Captura del modal de producto con la receta configurada visible | Supervisor / QA | | No | N/A |
| SYS-039 | HU-09: Como supervisor quiero eliminar productos que ya no están disponibles | El producto desaparece del catálogo y del POS | Funcional – Sistema | Eliminar producto existente desde el catálogo del Panel Dueño | Producto existente en la lista | Toast "Producto eliminado"; desaparece del catálogo y del POS | | | Captura del catálogo sin el producto eliminado | Supervisor / QA | | No | N/A |

---

### MÓDULO 10: Gestión de Personal

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-040 | HU-10: Como supervisor quiero crear usuarios para el personal para que puedan acceder al sistema | El usuario se guarda correctamente y puede iniciar sesión con sus credenciales | Funcional – Sistema | Crear nuevo usuario cajero con todos los datos completos y válidos | Nombre: "Ana" / Apellido: "García" / DNI: 87654321 / PIN: 5678 / Rol: Cajero | Modal de éxito aparece; usuario visible en la lista de personal | | | Captura del modal de éxito + captura de la lista de personal con el nuevo usuario | Supervisor / QA | | No | N/A |
| SYS-041 | HU-10: Como supervisor quiero que el sistema valide el DNI en tiempo real para evitar datos incorrectos | Al escribir más de 8 dígitos en el campo DNI, aparece un mensaje de error inmediato bajo el campo | Negativa | Escribir 9 dígitos en el campo DNI del formulario de personal | DNI: 123456789 (9 dígitos, en tiempo real) | Badge roja inmediata bajo el campo: "❌ Debes ingresar DNI de exactamente 8 dígitos" | | | Captura de la badge de error visible debajo del campo DNI mientras se escribe | QA | | No | N/A |
| SYS-042 | HU-10 | Al ingresar letras en el campo DNI, aparece error inmediato | Negativa | Escribir caracteres alfabéticos en el campo DNI | DNI: "ABCDE123" | Badge roja "❌ El DNI solo permite números" | | | Captura del badge de error en el campo DNI | QA | | No | N/A |
| SYS-043 | HU-10: Como supervisor quiero que el sistema valide que el nombre no contenga números ni símbolos | Al ingresar caracteres inválidos en el campo Nombre, aparece un error inmediato | Negativa | Escribir nombre con números en el campo Nombre del formulario | Nombre: "Ana123" (mientras se escribe) | Badge roja "❌ Solo se permiten letras, sin números ni símbolos" | | | Captura del badge de error en el campo Nombre | QA | | No | N/A |
| SYS-044 | HU-10 | Sistema impide registrar usuarios con DNI duplicado | Negativa | Intentar registrar un usuario con un DNI que ya existe en el sistema | DNI de un usuario ya registrado en la sucursal | Toast de error rojo "Ya existe un usuario registrado con ese DNI" | | | Captura del toast de error | QA | | No | N/A |
| SYS-045 | HU-10: Como supervisor quiero eliminar usuarios que ya no trabajan en el local | Al eliminar el usuario, este ya no puede acceder al sistema | Funcional – Sistema | Eliminar usuario existente de la lista de personal | Usuario activo en la lista de personal | Toast "Usuario eliminado del sistema"; desaparece de la lista | | | Captura de la lista de personal sin el usuario eliminado | Supervisor / QA | | No | N/A |

---

### MÓDULO 11: Inventario Inteligente (Escandallos)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-046 | HU-11: Como supervisor quiero registrar ingredientes para llevar el control del inventario | El ingrediente se guarda con sus unidades de medida, umbrales y factor de conversión | Funcional – Sistema | Crear nuevo ingrediente desde la pestaña Inventario del Panel Dueño | Nombre: "Leche" / Unidad base: ml / Unidad compra: litro / Factor: 1000 / Alerta: 2000ml / Crítico: 500ml | Toast "Ingrediente guardado correctamente"; aparece en la tabla con su semáforo de estado | | | Captura de la tabla de ingredientes con el nuevo ingrediente y su punto de color | Supervisor / QA | | No | N/A |
| SYS-047 | HU-11 | Sistema impide guardar ingrediente sin nombre | Negativa | Intentar guardar ingrediente con nombre vacío | Nombre: vacío | Toast "El nombre es obligatorio" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-048 | HU-11 | Sistema impide que el umbral crítico sea mayor o igual al umbral de alerta | Negativa | Ingresar umbral crítico mayor que el umbral de alerta | Alerta: 500ml / Crítico: 800ml | Toast "El umbral crítico debe ser menor que el de alerta" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-049 | HU-11: Como supervisor quiero reponer el stock de un ingrediente al recibir mercadería | Al reponer, el stock aumenta en la cantidad correcta en unidades base | Funcional – Sistema | Usar el botón "Reponer" en un ingrediente e ingresar la cantidad recibida en unidad de compra | Ingrediente existente / Cantidad: 5 litros | Toast "Stock repuesto exitosamente"; el stock sube 5000ml; el semáforo puede cambiar de color | | | Captura del nuevo stock en la tabla + cambio de color del semáforo (si aplica) | Supervisor / QA | | No | N/A |
| SYS-050 | HU-11: Como supervisor quiero registrar mermas para que el inventario sea preciso | La merma se descuenta del stock y queda registrada con motivo y responsable | Funcional – Sistema | Registrar una merma desde el modal correspondiente con motivo seleccionado | Ingrediente existente / Cantidad: 200ml / Motivo: "Quemado" | Toast "Pérdida registrada en el inventario"; el stock disminuye en 200ml | | | Captura del stock actualizado después de registrar la merma | Supervisor / QA | | No | N/A |
| SYS-051 | HU-11: Como supervisor quiero ver un semáforo visual del stock para identificar ingredientes en estado crítico | Un ingrediente con stock menor al umbral crítico muestra indicador rojo; entre crítico y alerta muestra amarillo; sobre alerta muestra verde | Funcional – Sistema | Verificar los tres estados del semáforo en ingredientes con distintos niveles de stock | Ingrediente 1: stock < criticalThreshold / Ingrediente 2: entre críticos / Ingrediente 3: stock > alertThreshold | Puntos de color correctos (rojo/amarillo/verde) en cada fila; contadores del semáforo superior actualizados | | | Captura de la tabla mostrando los tres colores del semáforo y el panel de contadores | Supervisor / QA | | No | N/A |
| SYS-052 | HU-11: Como dueño quiero que el inventario se descuente automáticamente al vender para no tener que actualizarlo a mano | Al cobrar un pedido con producto de tipo "Receta", los ingredientes de la receta se descuentan del stock | Funcional – Sistema | Cobrar pedido que incluye un producto con receta de ingredientes configurada; verificar el inventario después | Producto con receta asignada / Comanda cobrada exitosamente | El stock de los ingredientes de la receta disminuye en la cantidad configurada después del cobro | | | Captura del inventario antes del cobro + captura después del cobro mostrando el stock reducido | Supervisor / QA | | No | N/A |

---

### MÓDULO 12: Extras (Cremas, Adicionales, Toppings y Sabores)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-053 | HU-12: Como supervisor quiero crear extras para que los clientes personalicen su pedido | El extra se guarda y aparece disponible como opción en el POS al armar un pedido | Funcional – Sistema | Crear nuevo extra tipo Crema con nombre y precio desde el módulo Extras | Nombre: "Crema de Leche" / Tipo: Crema / Precio: S/ 1.00 / Categoría destino: existente | Toast "Extra guardado correctamente"; extra disponible como opción en el POS | | | Captura del extra en la lista de extras + captura de la opción disponible en el POS | Supervisor / QA | | No | N/A |
| SYS-054 | HU-12 | Sistema impide guardar extra sin nombre | Negativa | Intentar guardar extra con el campo nombre vacío | Nombre: vacío | Toast "El nombre es obligatorio" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-055 | HU-12 | Al eliminar un extra ya no aparece como opción en el POS | Funcional – Sistema | Eliminar extra existente desde la lista de extras | Extra existente en la lista | Toast "Extra eliminado"; desaparece de la lista y del modal de selección en el POS | | | Captura de la lista sin el extra eliminado | Supervisor / QA | | No | N/A |

---

### MÓDULO 13: Configuración General e Impresoras

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-056 | HU-13: Como supervisor quiero configurar parámetros generales del local como el número de mesas | Los cambios de configuración se guardan y se aplican en el sistema | Funcional – Sistema | Modificar el número de mesas y guardar la configuración general | Número de mesas: 20 | Toast "Configuración guardada correctamente"; cambios persisten al recargar | | | Captura del toast de confirmación | Supervisor / QA | | No | N/A |
| SYS-057 | HU-13: Como supervisor quiero agregar impresoras para la impresión de comandas y tickets | La impresora queda registrada y disponible para asignar a categorías | Funcional – Sistema | Agregar nueva impresora con nombre e IP válidos desde el modal | Nombre: "Caja Principal" / IP: 192.168.1.100 | Toast "Impresora guardada correctamente"; la impresora aparece en la lista | | | Captura de la lista de impresoras con la nueva impresora agregada | Supervisor / QA | | No | N/A |
| SYS-058 | HU-13 | Sistema impide guardar impresora sin nombre o sin IP | Negativa | Intentar guardar impresora con campos vacíos | Nombre: vacío / IP: vacío | Toast "El nombre y la IP son obligatorios" | | | Captura del toast de advertencia | QA | | No | N/A |
| SYS-059 | HU-13 | Al eliminar una impresora, desaparece de la configuración | Funcional – Sistema | Eliminar impresora existente de la lista de configuración | Impresora registrada en la lista | Toast "Impresora eliminada"; desaparece de la lista | | | Captura de la lista de impresoras sin la impresora eliminada | Supervisor / QA | | No | N/A |

---

### MÓDULO 14: Sincronización con Plataforma Web (DeliFlash)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-060 | HU-14: Como supervisor quiero sincronizar el menú con la web para que los clientes puedan hacer pedidos en línea | Al sincronizar, los productos y categorías quedan disponibles en la plataforma DeliFlash | Funcional – Sistema | Usar el botón de sincronización en el Panel Dueño y confirmar la operación | Menú local con categorías, productos y extras cargados | Toast "Sincronización exitosa — X elementos listos en DeliFlash" con el conteo real | | | Captura del toast de éxito con el número de elementos sincronizados | Supervisor / QA | | No | N/A |
| SYS-061 | HU-14 | Si no hay datos en la sede, el sistema informa al usuario en lugar de fallar silenciosamente | Negativa | Intentar sincronizar con un menú sin datos cargados | Menú sin productos o categorías | Toast de advertencia "No se encontraron datos en esta sede para sincronizar" | | | Captura del toast de advertencia | QA | | No | N/A |

---

### MÓDULO 15: Sistema de Notificaciones (Toast)

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-062 | HU-15: Como usuario quiero recibir confirmación visual de mis acciones para saber que el sistema respondió correctamente | Al completar una acción exitosa, aparece una notificación verde en la esquina de la pantalla que se cierra sola | Funcional – Sistema | Realizar una acción exitosa (guardar categoría, cobrar pedido, guardar personal, etc.) | Cualquier acción exitosa del sistema | Toast verde animado con ícono aparece en la esquina superior derecha y desaparece en ~3 segundos | | | Captura del toast verde visible con su mensaje de confirmación | QA | | No | N/A |
| SYS-063 | HU-15 | Al intentar una acción inválida, aparece notificación amarilla con el motivo específico | Negativa | Provocar una advertencia de validación (campo vacío, carrito vacío, límite de sabores, etc.) | Acción inválida: enviar comanda con carrito vacío | Toast amarillo con mensaje descriptivo del error específico | | | Captura del toast amarillo con el mensaje | QA | | No | N/A |
| SYS-064 | HU-15 | Los toasts desaparecen automáticamente por su propia barra de tiempo y pueden cerrarse con clic | Funcional – Sistema | Generar un toast, esperar que desaparezca solo; luego generar otro y cerrarlo con clic | Cualquier toast del sistema | El toast se auto-cierra al terminar la barra de progreso; también se puede cerrar haciendo clic sobre él | | | Capturas secuenciales mostrando el toast con barra consumida y la pantalla limpia | QA | | No | N/A |
| SYS-065 | HU-15 | Los toasts de error (rojo) tienen mayor tiempo de permanencia que los de éxito (verde) para que el usuario pueda leerlos | Funcional – Sistema | Generar toast de éxito y uno de error, comparar el tiempo de permanencia visualmente | Toast de éxito + Toast de error en situaciones distintas | Toast verde dura ~2.6 seg; toast rojo dura ~3.5 seg; el usuario tiene más tiempo para leer los errores | | | Capturas cronometradas de ambos tipos de toast | QA | | No | N/A |

---

### MÓDULO 16: Experiencia Visual — Tema y Ergonomía

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-066 | HU-16: Como usuario quiero cambiar al modo oscuro para trabajar con mayor comodidad en entornos con poca luz | Al activar el modo oscuro, toda la interfaz cambia a paleta oscura sin elementos ilegibles | Funcional – Sistema | Hacer clic en el botón 🌙 del header para activar el modo oscuro | Sistema en modo claro | Toda la interfaz cambia a paleta oscura; el botón muestra ☀️; el contraste de texto es legible | | | Captura del sistema completo en modo oscuro (header, comandas, modales) | QA | | No | N/A |
| SYS-067 | HU-16 | El usuario puede volver al modo claro desde el modo oscuro | Regresión | Con sistema en modo oscuro, activar modo claro haciendo clic en ☀️ | Sistema en modo oscuro | Interfaz regresa a paleta clara; el botón muestra 🌙; todos los módulos se ven correctamente | | | Captura del sistema en modo claro después de haber estado en oscuro | QA | | No | N/A |
| SYS-068 | HU-16: Como usuario quiero que el header se oculte al hacer scroll para tener más espacio de trabajo en pantallas pequeñas | Al bajar más de 60px el header desaparece; al subir reaparece | Funcional – Sistema | En un módulo con contenido largo (historial o inventario), hacer scroll hacia abajo y luego hacia arriba | Módulo con historial o lista larga de items | Header se oculta suavemente al bajar; reaparece al subir | | | Dos capturas: una con el header visible y otra con el header oculto al hacer scroll | QA | | No | N/A |
| SYS-069 | HU-16: Como empresa queremos que el pie de página de derechos de autor sea visible de forma discreta al llegar al final del contenido | El texto "DELIPOS™ · © 2026 Zero Tecnologyes" aparece al llegar al fondo de la página sin interrumpir el contenido principal | Funcional – Sistema | En cualquier módulo del sistema, hacer scroll hasta llegar al final de la página | Cualquier módulo del sistema | El pie de página aparece de forma sutil y discreta al llegar al fondo; no interfiere con ningún elemento | | | Captura del footer visible al fondo de la pantalla con el texto de derechos | QA | | No | N/A |

---

### MÓDULO 17: Reportes y Exportación de Datos

| ID Prueba | Historia de Usuario | Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Datos de Entrada | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|---------------------|------------------------|----------------|-------------------------------|-----------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| SYS-070 | HU-17: Como supervisor quiero consultar las ventas del día para tomar decisiones de negocio | El dashboard muestra los KPIs del día: total ventas, desglose por método de pago, número de órdenes y top productos | Funcional – Sistema | En el Panel Dueño → Dashboard, seleccionar fecha de hoy y aplicar el filtro | Fecha inicio: hoy / Fecha fin: hoy (con ventas registradas) | Tarjetas de KPI con valores correctos; gráficos de métodos de pago y tipos de pedido actualizados | | | Captura del dashboard completo mostrando todos los KPIs y gráficos | Supervisor / QA | | No | N/A |
| SYS-071 | HU-17: Como supervisor quiero exportar el reporte de ventas a Excel para análisis externo | Al hacer clic en exportar, se descarga un archivo .xlsx con los datos del período seleccionado | Funcional – Sistema | Con datos visibles en pantalla, hacer clic en el botón "Exportar a Excel" | Fechas con ventas registradas | Descarga del archivo Excel con columnas: Fecha, Estado, Tipo, Mesa, Mesero, Pago y Total | | | Captura del archivo descargado + vista de las primeras filas del Excel abierto | Supervisor / QA | | No | N/A |
| SYS-072 | HU-17 | Si no hay datos en el rango de fechas seleccionado, el sistema informa al usuario antes de intentar exportar | Negativa | Intentar exportar a Excel con un rango de fechas que no tiene ventas registradas | Rango de fechas sin ventas | Toast amarillo "No hay datos para exportar"; no se genera ni descarga ningún archivo | | | Captura del toast de advertencia | QA | | No | N/A |

---

&nbsp;

---

## PARTE 2 — PRUEBAS DE ACEPTACIÓN (UAT)

**Objetivo:** Confirmar que el sistema satisface las necesidades del usuario final, validando escenarios reales de negocio desde la perspectiva del operador del local, previo a la puesta en producción.

---

| ID Prueba | Historia de Usuario / Criterio de Aceptación | Tipo de Prueba | Descripción del Caso de Prueba | Resultado Esperado | Resultado Obtenido | Estado | Evidencia | Responsable | Observaciones | Automatizada | Herramienta |
|-----------|----------------------------------------------|----------------|-------------------------------|--------------------|--------------------|--------|-----------|-------------|---------------|--------------|-------------|
| UAT-001 | HU-03 / HU-05: Como cajero quiero atender una mesa completa desde que el cliente llega hasta que paga, sin necesidad de soporte técnico | UAT | Un cajero real crea una comanda para mesa, agrega productos con variaciones, sabores y extras, envía a cocina y cobra con efectivo. Verifica el ticket impreso. | El cajero completa el flujo completo en menos de 3 minutos sin ningún error ni confusión; el ticket se imprime correctamente | | | Video o capturas secuenciales del flujo: carrito armado → comanda activa → cobro → ticket impreso | Cajero del local (usuario real) | Evaluar si el flujo es intuitivo para el operador sin entrenamiento previo | No | N/A     |
| UAT-002 | HU-03 / HU-05: Como cajero quiero procesar pedidos para llevar de forma rápida y sin errores | UAT | Cajero procesa 3 pedidos para llevar con distintos métodos de pago (efectivo, Yape, tarjeta) y verifica que el historial los refleja correctamente | Los 3 pedidos se registran en menos de 5 minutos en total; el historial muestra el método de pago correcto en cada uno | | | Capturas del historial mostrando los 3 pedidos con sus respectivos métodos de pago | Cajero del local (usuario real) | | No | N/A |
| UAT-003 | HU-08 / HU-09: Como supervisor quiero actualizar el menú y que los cambios se vean inmediatamente en las comandas | UAT | Supervisor crea una categoría nueva, le agrega un producto con precio y variaciones, y un cajero verifica en el POS que el producto está disponible sin necesidad de cerrar la app | El producto creado aparece en el POS del cajero sin recargar; el precio y las variaciones son correctas | | | Captura de la creación en el admin + captura del POS mostrando el nuevo producto disponible | Supervisor + cajero (usuarios reales) | | No | N/A |
| UAT-004 | HU-10: Como supervisor quiero registrar al nuevo personal para que pueda acceder al sistema con sus propias credenciales | UAT | Supervisor crea usuario cajero. El nuevo cajero cierra sesión e inicia sesión con sus credenciales recién creadas. Verifica que accede correctamente con su rol. | El nuevo cajero accede sin problemas; ve el módulo de Comandas y NO el Panel Dueño; su nombre aparece en el header | | | Captura del supervisor creando el usuario + captura del login del nuevo cajero + captura del POS con su nombre | Supervisor + nuevo cajero (usuarios reales) | | No | N/A |
| UAT-005 | HU-07: Como encargado de turno quiero abrir la caja, registrar movimientos durante el día y cerrar el turno con el arqueo al final del día | UAT | Encargado abre caja con S/ 50.00, realiza ventas, registra 1 ingreso y 1 salida de efectivo, y al final del día cierra el turno ingresando el efectivo contado. Verifica el historial de turnos. | El arqueo muestra el cálculo correcto (base + ventas en efectivo + ingresos − salidas); la diferencia con lo contado es coherente; el turno aparece en el historial | | | Capturas de cada etapa: apertura → movimientos → cierre → historial con el arqueo guardado | Cajero / Supervisor (usuarios reales) | | No | N/A |
| UAT-006 | HU-17: Como dueño quiero revisar cuánto se vendió hoy y qué productos tuvieron más salida para tomar decisiones | UAT | Supervisor abre el Panel Dueño, filtra por la fecha del día actual y revisa el dashboard de ventas | El supervisor ve el total vendido, el desglose por método de pago y el top de productos del día en menos de 30 segundos | | | Captura del dashboard completo con datos del día visibles | Supervisor / Dueño (usuario real) | | No | N/A |
| UAT-007 | HU-11: Como dueño quiero saber en todo momento si hay ingredientes que se están agotando para hacer el pedido a tiempo | UAT | Supervisor entra al módulo Inventario, identifica ingredientes en estado amarillo o rojo usando el semáforo, repone uno y registra una merma en otro. Verifica los cambios de color. | El semáforo permite identificar rápidamente el estado del stock; las acciones de reposición y merma actualizan los colores sin necesidad de recargar | | | Captura del semáforo antes y después; capturas de los modales de reposición y merma | Supervisor / Dueño (usuario real) | | No | N/A |
| UAT-008 | HU-11 / HU-09: Como dueño quiero que el inventario baje automáticamente al vender para no tener que actualizarlo a mano | UAT | Supervisor revisa el stock de un ingrediente en el inventario, el cajero cobra un pedido con producto de tipo receta, y el supervisor verifica que el stock bajó correctamente | El supervisor observa la reducción del stock sin intervención manual; si el stock baja del umbral, el semáforo cambia de color automáticamente | | | Capturas del stock antes y después de la venta; captura del semáforo con el cambio de color | Supervisor + cajero (usuarios reales) | | No | N/A |
| UAT-009 | HU-15: Como operador del sistema quiero que el sistema me avise claramente de lo que ocurre en todo momento sin interrumpir mi trabajo | UAT | Operador realiza una serie de acciones válidas e inválidas en distintos módulos y evalúa si los mensajes de toast son comprensibles y no interrumpen el flujo de trabajo | Los mensajes son claros y en lenguaje natural; el operador entiende en todo momento si la acción fue exitosa o fallida; los toasts no bloquean la pantalla | | | Capturas de distintos toasts en diferentes módulos (éxito verde, advertencia amarilla, error rojo) | Cajero + Supervisor (usuarios reales) | Evaluar desde la perspectiva del operador sin conocimiento técnico | No | N/A |
| UAT-010 | Todas las HU — Prueba de Regresión Global en Condiciones Reales | Beta | Equipo completo (cajero + supervisor) simula un día completo de operación: apertura de caja → ventas de mesa y llevar → reposición de inventario → cierre de turno → revisión de reportes | El sistema opera sin errores ni interrupciones durante todo el flujo del día laboral; todos los módulos funcionan correctamente entre sí | | | Video del flujo operativo completo o capturas de cada etapa clave del día | Equipo completo (cajero + supervisor, usuarios reales) | Verificar que el inventario, los toasts, el footer y demás mejoras recientes no generaron regresiones en funciones anteriores | No | N/A |

---

&nbsp;

---

## RESUMEN DE COBERTURA POR MÓDULO

| Módulo | Pruebas SYS | Pruebas UAT | Nivel de Cobertura |
|--------|:-----------:|:-----------:|-------------------|
| Autenticación | 4 | 1 (UAT-004 parcial) | Alta |
| Control de Roles | 2 | 1 (UAT-004) | Alta |
| Comandas — Creación y Envío | 5 | 2 (UAT-001, UAT-002) | Alta |
| Comandas — Personalización | 5 | 1 (UAT-001) | Alta |
| Cobro de Pedidos | 5 | 2 (UAT-001, UAT-002) | Alta |
| Gestión de Comandas | 2 | — | Media |
| Turnos de Caja | 8 | 1 (UAT-005) | Alta |
| Categorías del Menú | 4 | 1 (UAT-003) | Alta |
| Productos del Menú | 4 | 1 (UAT-003) | Alta |
| Gestión de Personal | 6 | 1 (UAT-004) | Alta |
| Inventario (Escandallos) | 7 | 2 (UAT-007, UAT-008) | Alta |
| Extras | 3 | — | Media |
| Configuración e Impresoras | 4 | — | Media |
| Sincronización DeliFlash | 2 | — | Media |
| Sistema de Notificaciones | 4 | 1 (UAT-009) | Alta |
| Experiencia Visual | 4 | — | Media |
| Reportes y Exportación | 3 | 1 (UAT-006) | Alta |
| **TOTAL** | **72** | **10** | **Alta** |

---

## LEYENDA DE ESTADOS

| Estado | Descripción |
|--------|-------------|
| ✅ Aprobado | La prueba se ejecutó y el resultado obtenido coincide con el esperado |
| ❌ Fallido | El resultado obtenido difiere del esperado o el sistema generó un error |
| 🔄 En revisión | La prueba requiere aclaración adicional o fue ejecutada parcialmente |
| ⏳ Pendiente | La prueba no ha sido ejecutada aún |

---

## LEYENDA DE TIPOS DE PRUEBA

| Tipo | Descripción |
|------|-------------|
| Funcional – Sistema | Verifica que el sistema ejecuta correctamente la funcionalidad esperada |
| Negativa | Verifica que el sistema rechaza correctamente las entradas o acciones inválidas |
| Regresión | Verifica que cambios recientes no rompieron funcionalidades anteriores |
| UAT | Prueba de aceptación realizada por el usuario final en escenarios reales de negocio |
| Beta | Prueba de integración total del sistema en condiciones operativas reales |

---

*DELIPOS™ — Plan de Pruebas del Sistema v1.0*  
*Zero Tecnologyes © 2026 — Documento de uso interno*
