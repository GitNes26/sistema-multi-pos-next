# VERSIONES — Multi-POS

> Registro cronológico de versiones y progreso del sistema.
> Este archivo se actualiza **automáticamente** en cada commit (hook de Git).

## Esquema de versionado

Formato: `MAJOR.MINOR.PATCH.REVISION` (X.X.X.X)

| Nivel | Nombre | ¿Qué abarca? |
|-------|--------|--------------|
| 1º | Major | Cambios rompedores o re-arquitectura (rompen compatibilidad) |
| 2º | Minor | Nuevas funcionalidades compatibles con lo anterior |
| 3º | Patch | Corrección de bugs o mejora de funcionalidad existente |
| 4º | Revision | Ajustes finos: UI/UX, estilos, documentación, refactor |

> Al subir un dígito, los dígitos a su derecha se reinician a `0`.

## Prefijos de commit

| Prefijo | Nivel que sube | Ejemplo |
|---------|----------------|---------|
| `breaking:` / `major:` | Major (1º) | `breaking: migré la base de datos` |
| `feat:` / `feature:` | Minor (2º) | `feat: agregué el portal de clientes` |
| `fix:` / `perf:` | Patch (3º) | `fix: corregí el bug del QR` |
| `ui:` / `ux:` / `style:` | Revision (4º) | `ui: rediseñé la landing page` |
| `docs:` / `chore:` / `refactor:` / `test:` / `build:` / `ci:` | Revision (4º) | `docs: actualicé la documentación` |

---

## Historial

### [0.83.0.0] — 2026-12-26
- **Tipo:** `feat` (Minor)
- feat: cobrar servicios y rentas en el POS, cambiar y cancelar con autorizacion por numero y PIN, estacion compartida en POS, pedidos, agenda, rentas e inventario, avisos de confirmacion visibles y flyers, landing y manuales actualizados

### [0.82.0.0] — 2026-12-25
- **Tipo:** `feat` (Minor)
- feat: cobro unico en POS, pedidos y servicios (pagos combinados y divididos), estacion compartida con numero de empleado y PIN, PIN de supervisor validado en servidor y anuncios en turnos

### [0.81.0.0] — 2026-12-21
- **Tipo:** `feat` (Minor)
- feat: flyers por giro (visual y detallado) en /flyers, ordenes sin vehiculo ya no lo mencionan y guiones de video del flujo de autolavado y barberia

### [0.80.0.0] — 2026-12-17
- **Tipo:** `feat` (Minor)
- feat: deslizar entre categorias del catalogo en el POS con el dedo, arrastre de clic o gesto de dos dedos en trackpad

### [0.79.0.0] — 2026-12-04
- **Tipo:** `feat` (Minor)
- feat: tocar un producto con toppings o tamanos en el ticket del POS lo reabre para editarlo (constructor precargado o selector de tamano) mientras no se cobre ni se envie a cocina, y en el carrito del portal se edita todo producto armado

### [0.78.0.0] — 2026-12-03
- **Tipo:** `feat` (Minor)
- feat: metodo de pago Transferencia al cobrar en agenda, reservaciones y ordenes de servicio (botones en una sola fila y APIs de cobro que lo aceptan)

### [0.77.0.0] — 2026-12-03
- **Tipo:** `feat` (Minor)
- feat: metodo de pago Transferencia en pago rapido y personalizado del POS (todas las opciones en una sola fila), al cobrar pedidos y en reembolsos, con migracion que solo agrega el valor al ENUM

### [0.76.1.0] — 2026-12-03
- **Tipo:** `fix` (Patch)
- fix: el enlace del ticket por WhatsApp siempre lleva el dominio (usa el host del request si la URL configurada falta o es invalida) y boton Enviar PDF para compartir el ticket como archivo donde el equipo lo permite

### [0.76.0.0] — 2026-12-03
- **Tipo:** `feat` (Minor)
- feat: boton de WhatsApp junto a Imprimir en tickets de venta, pedido y devolucion (numero del cliente editable, enlace firmado al PDF) y mensaje configurable en Datos de la empresa con columna opcional whatsappTicketMessage

### [0.75.0.0] — 2026-11-27
- **Tipo:** `feat` (Minor)
- feat: control de suscripciones con inicio, frecuencia de pago y calculo del vencimiento (columna opcional billingMonths, sin alterar fechas existentes) y calendario sin tope con mes y anio escribibles

### [0.74.0.0] — 2026-11-23
- **Tipo:** `feat` (Minor)
- feat: selector de filas por pagina (10/20/50/100) en las tablas, incluido el pie de Productos y Ventas, y altura maxima con encabezado fijo en DataTable para evitar el scroll vertical de la pagina

### [0.73.0.0] — 2026-11-23
- **Tipo:** `feat` (Minor)
- feat: variantes sin stock en el POS solo bloquean la presentacion agotada, inventario sin registros repetidos para presentaciones ligadas por receta (listas, excel, plantilla, revisiones, reorden, panel y reportes), el scroll ya no cambia campos numericos, tabla de productos sin recorte a 10 filas y boton Agregar mas alto en escritorio

### [0.72.0.0] — 2026-11-23
- **Tipo:** `feat` (Minor)
- feat: bandera isService en productos (un producto sencillo sin inventario ya no se confunde con un servicio, con migracion y respaldo de los servicios existentes) y boton Agregar mas alto en el constructor del POS

### [0.71.0.0] — 2026-11-23
- **Tipo:** `feat` (Minor)
- feat: toppings con descripcion e icono i en el constructor del POS y portal, tipo de producto sin conversion automatica a servicio, disponible en venta para cualquier producto sin inventario, constructor del POS redimensionable con pie de botones mas altos, y edicion de usuarios (nombre, correo, telefono y contrasena) en Usuarios y permisos y en Organizaciones y roles

### [0.70.2.0] — 2026-11-20
- **Tipo:** `fix` (Patch)
- fix: sin scroll horizontal en el modal de suscripciones (flechas del carrusel dentro del ancho) y el selector Basar los accesos en un plan ahora muestra el plan elegido

### [0.70.1.0] — 2026-11-20
- **Tipo:** `fix` (Patch)
- fix: expandir y contraer con animacion suave en ambos sentidos (colapsables con curva mas gradual y nuevo componente Expandable en historiales, recepciones de compras, mapa de ubicacion y detalle de cocina)

### [0.70.0.0] — 2026-11-20
- **Tipo:** `feat` (Minor)
- feat: carrusel con flechas en planes y vigencia de suscripciones, accesos del plan Personalizado basados en un plan existente y colapsables, y expandir/contraer con animacion suave en todos los colapsables

### [0.69.0.0] — 2026-11-20
- **Tipo:** `feat` (Minor)
- feat: plan Personalizado en Control de suscripciones (plan propio de la empresa con precio, sucursales, empleados y accesos libres, fuera del catalogo de planes) y etiquetas largas de promociones en tickets sin encimarse (PDF y pantalla)

### [0.68.0.0] — 2026-11-20
- **Tipo:** `feat` (Minor)
- feat: quitar reglas por presentacion en topicos, receta e insumos mejor explicada, entero y porciones con una sola existencia (variantes del mismo producto o producto ligado, piezas vendibles en POS y portal, decimales en inventario) y mensajes claros cuando falta inventario o insumo

### [0.67.0.0] — 2026-11-19
- **Tipo:** `feat` (Minor)
- feat: codigo de barras del ticket en el recibo del portal del cliente y bandera Demo en suscripciones (prueba gratis con dias controlados desde Control de suscripciones, sin cobro ni conteo en ingresos, aviso con dias restantes y costo en Mi plan, NESSIK Test como demo en los seeders)

### [0.66.0.0] — 2026-11-18
- **Tipo:** `feat` (Minor)
- feat: menus por modo de negocio y arreglo del congelamiento del menu en movil, validacion de empresa activa en servidor con reintento en el selector, pruebas e2e al dia (asistentes de compras, listas del portal, tipo de producto), word del analisis regenerable con docs:word, guiones de videos narrados y videos fuera del repositorio

### [0.65.0.0] — 2026-11-09
- **Tipo:** `feat` (Minor)
- feat: pantalla de turnos para la clientela en negocios de servicios (en proceso con etapas, tiempo transcurrido y estimado, cola en espera y listos con aviso visual, sonido y voz), acceso desde ordenes de servicio, privacidad de datos, pruebas y documentacion

### [0.64.0.0] — 2026-11-09
- **Tipo:** `feat` (Minor)
- feat: cobro automatico de membresias por la pasarela de pagos en linea de la empresa (desbloqueo solo del superadmin), gestion manual de miembros, funciones por tipo de negocio exigidas en servidor y menu (fidelidad, garantias, bahias y envases), interruptor de venta en el modal del POS, datos demo y asistentes de verticales, pruebas de integracion y e2e al dia y landing actualizada

### [0.63.0.0] — 2026-11-09
- **Tipo:** `feat` (Minor)
- feat: fase 5 y 6 con programas de fidelidad (tarjeta de visitas, paquetes y membresias con vigencia, aviso y condiciones), garantias de servicio con leyenda en ticket y canje en caja y portal, plantillas de arranque, paquetes de renta, citas con personal opcional, agenda por lugar y reserva desde el portal, permisos y roles propios, carrusel de planes y manual

### [0.62.0.0] — 2026-11-08
- **Tipo:** `feat` (Minor)
- feat: envases con devolucion que libera pendientes, saldo por cliente y retenido por bajas, depositos de renta en caja y corte con hoja imprimible, y barberia con ficha de estilo y cita que pasa a orden de servicio al llegar

### [0.61.0.0] — 2026-11-07
- **Tipo:** `feat` (Minor)
- feat: el importe de envases ya no bloquea la venta (queda pendiente a nombre del cliente con avisos en el cobro y el ticket), devolucion que solo cierra pendientes sin importe pagado y baja de envases que no regresan

### [0.60.0.0] — 2026-11-07
- **Tipo:** `feat` (Minor)
- feat: importe de envases retornables en el punto de venta (cobro aparte del total con canje, devolucion en efectivo y corte), interruptor de servicios en la ficha del producto y rentas con deposito, entrega y devolucion con revisiones y cargos por retraso o danos

### [0.59.1.1] — 2026-11-07
- **Tipo:** `test` (Revision)
- test: pruebas de agenda ajustadas a la politica de citas, conteo de wizards del modo hibrido y registro de la comparacion de regresion contra la version anterior

### [0.59.1.0] — 2026-11-07
- **Tipo:** `fix` (Patch)
- fix: busqueda de clientes en el servidor en los selectores, tablero que abre el flujo con ordenes y salta al de la orden nueva, revision que lleva a la fila con error, panel de servicios del POS en pantallas angostas, salvavidas del splash si el JavaScript no llega y datos de apoyo para revisar pantallas

### [0.59.0.0] — 2026-11-07
- **Tipo:** `feat` (Minor)
- feat: listas de revision de ingreso y entrega con foto de los problemas, obligatorias opcionalmente antes de avanzar o cobrar, con motor reutilizable para rentas

### [0.58.0.0] — 2026-11-07
- **Tipo:** `feat` (Minor)
- feat: portal del cliente con mis vehiculos y seguimiento en vivo de sus servicios, bahias como espacio cajon o carril que se liberan al quedar listo el vehiculo y tablero con ocupacion de bahias

### [0.57.0.0] — 2026-11-07
- **Tipo:** `feat` (Minor)
- feat: verticales fase 0 y 1 (vehiculos del cliente, bahias, politica de citas con horario, reagenda y tolerancia, ordenes de servicio con flujos por etapas, llavero, tablero en vivo y cobro ligado a venta), permisos propios por rol y avisos al cliente por canales intercambiables

### [0.56.0.0] — 2026-11-06
- **Tipo:** `feat` (Minor)
- feat: filtros de productos con selector, categoria padre incluye subcategorias, alta de valores en lote con flechas, boton maximo en toppings, interruptor de servicios en el POS en tiempo real con permiso propio y directorio de negocios con sucursales, filtros y orden por cercania

### [0.55.0.0] — 2026-10-30
- **Tipo:** `feat` (Minor)
- feat: purga diaria de notificaciones en segundo plano, sondeos que se pausan con la pestana oculta y pantallas de carga con marca (splash con barra de avance y esqueletos al cambiar de pantalla)

### [0.54.0.1] — 2026-10-30
- **Tipo:** `refactor` (Revision)
- refactor: avisos en vivo (KDS, notificaciones, portal y mesas) centralizados en un modulo realtime con punto de enlace para Redis, sin cambiar el comportamiento actual

### [0.54.0.0] — 2026-10-30
- **Tipo:** `feat` (Minor)
- feat: escalabilidad con indices compuestos, cache con single-flight, cola de trabajos en segundo plano, pool de conexiones, conteos sin _count y pruebas de carga con trafico simulado

### [0.53.0.0] — 2026-10-23
- **Tipo:** `feat` (Minor)
- feat: iconos y logo por defecto con fondo degradado azul-verde y la marca en blanco, sin perder el logo

### [0.52.1.0] — 2026-10-23
- **Tipo:** `fix` (Patch)
- fix: importacion de existencias por nombre para productos sin sku, cantidad vacia ya no deja el stock en cero, stock minimo opcional y busqueda sin acentos

### [0.52.0.0] — 2026-10-23
- **Tipo:** `feat` (Minor)
- feat: logo e iconos oficiales del sistema (la empresa con logo propio lo reemplaza en pantalla, tickets y reportes), carga masiva de productos que crea sola las categorias y acepta existencia inicial, stock minimo y costo, menu lateral con las pantallas mas usadas de cada persona y guia de producto actualizada

### [0.51.0.0] — 2026-10-21
- **Tipo:** `feat` (Minor)
- feat: flyers en una url corta y facil de recordar (/flyers) en el dominio de produccion

### [0.50.0.0] — 2026-10-21
- **Tipo:** `feat` (Minor)
- feat: flyers servidos desde una ruta no listada del dominio de produccion, sin indexar

### [0.49.0.0] — 2026-10-21
- **Tipo:** `feat` (Minor)
- feat: landing y flyers actualizados con pedidos para varias personas, gastos con retiro de caja, ganancias con costo real, cliente con lealtad antes de cobrar y aclaracion de planes

### [0.48.0.0] — 2026-10-19
- **Tipo:** `feat` (Minor)
- feat: pedir para varias personas (POS y portal) con nombre por producto en cocina, ticket y pedidos, Kit POS en la landing con modulo de edicion, y P1 de flujo: aviso de caja, glosario relajado, menu basico, pantalla sin acceso, errores claros y carrito que no se pierde

### [0.47.0.0] — 2026-10-18
- **Tipo:** `feat` (Minor)
- feat: convencion de campo obligatorio con asterisco rojo aplicada a los formularios, documentada en AGENTS y guia de formularios, con prueba que protege el asterisco

### [0.46.0.0] — 2026-10-18
- **Tipo:** `feat` (Minor)
- feat: precios de planes redondeados, stock minimo al crear producto, aviso de productos sin costo, precio obligatorio, gastos con retiro de caja, ganancias con costo de lo vendido, cliente antes de cobrar con lealtad, plan Miscelanea y asistentes actualizados

### [0.45.0.0] — 2026-10-16
- **Tipo:** `feat` (Minor)
- feat: nuevo plan Miscelanea en el seeder (sin traslados, CEDIS ni nomina) y Esencial con cocina, agenda de citas, reservaciones y entregas a domicilio

### [0.44.0.0] — 2026-10-14
- **Tipo:** `feat` (Minor)
- feat: hora actual y fecha de hoy en los selectores, letra menor en el selector de hora, flechas para desplazar filtros segmentados y leyendas en modales

### [0.43.0.0] — 2026-10-14
- **Tipo:** `feat` (Minor)
- feat: busqueda sin mayusculas ni acentos en filtros y selectores, icono por campo segun su dato, encabezado del modal con icono y leyenda, campo de texto largo unificado, fecha y hora a ancho completo e interacciones con cursor y animacion minimalista

### [0.42.0.0] — 2026-10-12
- **Tipo:** `feat` (Minor)
- feat: traslados con llegada confirmada por el chofer que habilita la recepcion, chofer por trabajador o nombre libre con boton bloqueado al confirmar, detalle del traslado en Mis Entregas y flyers ilustrados

### [0.41.1.0] — 2026-10-12
- **Tipo:** `fix` (Patch)
- fix: traslados con chofer, vehiculo y llegada en su seccion y validaciones de quien recibe, preparar pedido que no navegaba, landing con las funciones nuevas y flyers de presentacion

### [0.41.0.0] — 2026-10-10
- **Tipo:** `feat` (Minor)
- feat: cambio de tienda en el portal recarga con esqueletos, atras cierra solo el overlay abierto, articulos ya llevados a la mesa requieren supervisor, selector de mesas con avance del servicio, historial de mesas en linea de tiempo, comanda activa como acordeon y documentacion

### [0.40.3.0] — 2026-10-10
- **Tipo:** `fix` (Patch)
- fix: el perfil del portal devolvia el numero de cliente vacio (ahora siempre se muestra y se asigna si falta) e indicaciones del plano visibles en la edicion a pantalla completa

### [0.40.2.0] — 2026-10-09
- **Tipo:** `fix` (Patch)
- fix: texto de la guia de diseno que rompia la compilacion de estilos y dejaba la aplicacion sin cargar

### [0.40.1.0] — 2026-10-09
- **Tipo:** `fix` (Patch)
- fix: enlace de activacion estable al registrarse, mapa que no se traba dentro de dialogos, numero de cliente arriba del nombre y en el login, QR del ticket a dos columnas, historial de puntos sin eliminar, cantidad editable en el detalle del producto y plano a pantalla completa sin desplazamiento

### [0.40.0.0] — 2026-10-09
- **Tipo:** `feat` (Minor)
- feat: cliente compartido entre negocios con registro publico y selector de negocio, POS que alterna mesas y pedidos para llevar, menu QR como mesero digital con carrito compartido, escaleras y PDF del plano con edicion a pantalla completa, devoluciones con precio realmente pagado y resumen a dos columnas, traslados con chofer e interfaz propia, logo y QR de la app en tickets y documentos, IVA en 0 y numero de cliente en el perfil

### [0.39.0.0] — 2026-10-05
- **Tipo:** `feat` (Minor)
- feat: rol Trabajador completo con todos los permisos operativos, boton limpiar filtros en pantallas con busqueda, cobro de la diferencia en cambios mas caros y documentacion

### [0.38.0.0] — 2026-10-05
- **Tipo:** `feat` (Minor)
- feat: notificaciones de pedido al tablero en vivo, pedidos y KDS en tiempo real sin envios en cocina, portal actualiza el seguimiento por SSE, cobro en LISTO sin cerrar el modal, etiqueta de granel sin empalme, resumen de ubicacion en el portal, devoluciones con bonificacion a puntos o credito con cliente y saldos, cupon con codigo e impresion, diferencia de cambio entregada desde caja, cantidad editable sin desmarcar, busqueda de movimientos de inventario, numeros de mesa liberados, IVA oculto en 0 y cobro en cero con cupon en el POS

### [0.37.0.0] — 2026-10-05
- **Tipo:** `feat` (Minor)
- feat: mis direcciones del portal con edicion y pin en mapa, reservacion inmersiva por pasos, impresion completa de traslados, ver e imprimir cotizaciones y ordenes de compra, nomina con conceptos editables, captura rapida en entrada por defecto, flecha de regreso del repartidor, teclado segun tipo de dato con selectores de fecha y hora, permiso payroll.manage y documentacion

### [0.36.0.0] — 2026-10-05
- **Tipo:** `feat` (Minor)
- feat: portal con tienda en modo lista para armar listas de compras, cantidad editable (tocar para escribir) en carrito, resumen del pedido y listas, resumen del pedido con foto y controles y avisos visibles de por que el pago esta bloqueado (tienda cerrada, fuera de horario, pedido minimo y zona de entrega)

### [0.35.0.0] — 2026-10-05
- **Tipo:** `feat` (Minor)
- feat: selector de mapa a pantalla completa en todo input de direccion, sugerencias cercanas a la ubicacion del usuario (Google Places y Nominatim acotados), mensaje de GPS que ya no persiste y surtido de pedidos rediseñado con foto del producto, cantidad, topicos, barra de avance fija y acciones adaptadas a celular y tablet

### [0.34.0.0] — 2026-10-02
- **Tipo:** `feat` (Minor)
- feat: confirmacion al completar una preparacion sin articulos marcados, el detalle del pedido baja al aviso de repartidor asignado con el boton para continuar e interfaz del repartidor (mis entregas y disponibles, aceptar, mapa con ruta, cliente, articulos, cobro, salir en camino, llegada y confirmacion con PIN o QR)

### [0.33.0.0] — 2026-10-02
- **Tipo:** `feat` (Minor)
- feat: segunda pasada responsive del panel administrativo: tablet sin desborde en la cabecera (nombre de usuario y buscador compactos), chips de apariencia, encabezados ordenables de reportes, iconos de notificaciones y campo de capacidad de mesas con area tactil

### [0.32.0.0] — 2026-10-02
- **Tipo:** `feat` (Minor)
- feat: paginas administrativas adaptadas a telefono y tablet: cabecera sin desborde, pestañas desplazables con area tactil de 44 px, tablas con refrescar, columnas y paginacion tactiles, combobox tactil y editor de horarios que cabe en pantallas angostas

### [0.31.0.0] — 2026-10-02
- **Tipo:** `feat` (Minor)
- feat: mapa de seguimiento contenido con ruta restante y boton de centrar al repartidor, PIN y QR visibles en modo oscuro, direccion de entrega con autocompletado, mi ubicacion, destinos guardados y mapa a pantalla completa con pin; mesa manual en el ticket; comandas separadas de pedidos (comer aqui o para llevar), cuenta abierta por mesa que se recarga y se cobra al final, comandas listas que permanecen en cocina hasta servirse y cronometros de cocina al segundo

### [0.30.0.0] — 2026-10-01
- **Tipo:** `feat` (Minor)
- feat: lineas de articulos expandibles y sin topicos en el nombre (ticket POS, carrito y resumen del portal, tickets y ventas), variantes del POS en cuadricula, Favoritos resaltado, Monedero oculto en cobro personalizado, propina y total pagado en el ticket, PWA que abre los enlaces internos en la misma ventana y busqueda de ventas desde el enlace, texto largo contenido en devoluciones, guia paso a paso de nomina y asignacion/aceptacion de repartidor con seguimiento en pedidos a domicilio

### [0.29.0.0] — 2026-10-01
- **Tipo:** `feat` (Minor)
- feat: permiso para ver estadisticos del Panel (panel.stats) con respaldo para roles y planes existentes; seeder de NESSIK Test cargado con los ids de produccion (productos con variantes y topicos, inventario, ventas, pedidos, traslados, compras y promociones) de forma idempotente y sin devoluciones

### [0.28.0.0] — 2026-10-01
- **Tipo:** `feat` (Minor)
- feat: carrito del portal persistente y variante preseleccionada en el constructor; ticket POS compacto con cantidad editable, Favoritos mas vendidos, promociones al pie del catalogo y cliente/descuento/mesa/dividir en una fila; propina visible en el ticket y venta de pedidos sin contarla como ingreso; devoluciones con folio DEV, una por venta, cambio que descuenta inventario con aviso de existencia y tickets de venta y devolucion unificados con marca de reimpresion; productos con filtro y columna de variantes, tabla de variantes con flechas y orden por opcion y duplicar producto; proveedor preferido unico, cotizacion en 3 pasos con resumen y pedido sugerido con precio por proveedor, historial de recepciones ligado a su orden; traslados con documento imprimible, quien recibio y boton de traslado finalizado, permisos por etapa y roles de sistema editables solo por el superAdmin; datos de transferencia bancaria en el cobro del POS; lista de clientes en Credito; panel con pulso operativo, logo de fondo y accesos rapidos; captura de inventario con flechas y guardado rapido; safe areas del POS y cabeceras

### [0.27.0.0] — 2026-09-28
- **Tipo:** `feat` (Minor)
- feat: switch Abierto/Cerrado del negocio con reapertura al siguiente dia habil, mañana, fecha u hora o manual, aviso y badge siempre visibles en el portal y pedidos bloqueados durante el cierre; filtro de productos tipo Servicio; el constructor usa el nombre de la opcion de variantes; Guardar cambios del producto tambien guarda variantes, topicos y reglas; corregido el cobro de productos personalizados con topicos opcionales o solo indicaciones en POS y portal, el portal ya no exige existencia a productos sin control de inventario ni valida las opciones de tamaño como topicos; editar productos personalizados desde el carrito del portal y la tarjeta respeta el tamaño elegido

### [0.26.0.0] — 2026-09-28
- **Tipo:** `feat` (Minor)
- feat:se agrego switch para abirir y cerrar negocio de imprevisto y se ve reflejado en el portal

### [0.25.0.0] — 2026-09-28
- **Tipo:** `feat` (Minor)
- feat: los pedidos del portal ahora son ventas (folio PED-, ticket, descuento de inventario con movimientos, caja de la sucursal y puntos) al cobrarse en tienda o entregarse, con opcion de registrar la venta de pedidos anteriores; detalle del pedido rediseñado con recorrido animado, que sigue y contacto; Pedidos y Monitoreo unidos en una sola pagina con tablero en vivo y lista; inventario selecciona la primera sucursal o CEDIS al cambiar de tipo; reglas por tamaño y precios de topicos desde la creacion del producto; constructor del POS con eleccion de tamaño como en el portal

### [0.24.0.0] — 2026-09-27
- **Tipo:** `feat` (Minor)
- feat: inicio de sesion con correo, telefono o numero de nomina/cliente; los planes definen los permisos incluidos y limitan a todos los roles de la empresa (propietario incluido) con candados en el editor de roles, menu y pantallas bloqueadas que llevan a Mi plan, y editor de planes con permisos por modulo; CEDIS con existencias en la empresa de pruebas NESSIK Test para probar traslados

### [0.23.1.0] — 2026-09-27
- **Tipo:** `fix` (Patch)
- fix: recepcion de traslados e importacion de existencias ya no fallan con variantes (se busca la fila por su clave unica), el superAdmin puede abrir suscripciones, planes y menu sin elegir empresa, usuarios distingue equipo y clientes del portal en lugar de marcarlos sin empresa, vista previa del traslado muestra enviara y recibira, y titulo en control de suscripciones

### [0.23.0.0] — 2026-09-27
- **Tipo:** `feat` (Minor)
- feat: nomina ligera (configuracion de pago por empleado con horario, horas extra, festivos, descansos, comisiones y propinas; percepciones y deducciones configurables; periodos con captura manual, cierre, pago y recibo impreso o por correo que no es CFDI), bascula conectada al POS por puerto serie con animacion de peso y precio en vivo y modo de prueba, animacion de traslados entre sucursales, captura rapida de inventario con escaner, modo sumar y minimos sugeridos por ventas, pedidos sugeridos por proveedor al llegar al minimo que generan ordenes de compra, conciliacion de inventario al cambiar el tipo de producto y ocultar productos desactivados, tipo Servicio explicado y guia de variantes, topicos y receta en productos personalizados, rediseño de credito, control de suscripciones y organizaciones y roles, seccion de menu Plataforma exclusiva del superAdmin, portal de clientes con identidad por seccion en pedidos, listas, credito, favoritos, notificaciones, combos y metodos de pago, y empresa de pruebas NESSIK Test en el seeder de produccion

### [0.22.0.0] — 2026-09-27
- **Tipo:** `feat` (Minor)
- feat: flujo de traslados de inventario (solicitud, preparacion, despacho con GPS del chofer y recepcion con diferencias), rediseño y correccion de datos de todos los reportes, asistentes guiados para combos y ordenes de compra, armado de producto mas didactico en POS y portal, seguimiento de pedido estilo app de delivery, flyers con 10 diseños por tipo, lector QR que explica por que no abre la camara, imagen ilustrada por defecto en productos y categorias, landing dinamica con desplazamiento suave, flecha de regreso en logins y legales, y etiquetas de estado compartidas

### [0.21.0.0] — 2026-09-26
- **Tipo:** `feat` (Minor)
- feat: se mejoro diseño con Clau y se agrego qr de usuario y otras mejoras

### [0.20.3.6] — 2026-09-25
- **Tipo:** `ui` (Revision)
- ui: se mejoro el ticekt, se la leyenda que se envia por whats, las politicas y los correos y los wizard

### [0.20.3.5] — 2026-09-24
- **Tipo:** `ui` (Revision)
- ui: se mejoro la experiencia para guardar clientes y enviar correo

### [0.20.3.4] — 2026-09-24
- **Tipo:** `ux` (Revision)
- ux: se mejoro interfaz de POS de productos tipo Personalizada

### [0.20.3.3] — 2026-09-24
- **Tipo:** `ux` (Revision)
- ux: se mejoro interfaz de POS, se agregaron más opciones de catalogos

### [0.20.3.2] — 2026-09-23
- **Tipo:** `ux` (Revision)
- ux: se mejoro la experiencia para mesas y para el producto personalizado, dando varias maneras de generar el producto/servicio, y se implementa correos para recuperar contraseña y cambiarla

### [0.20.3.1] — 2026-09-23
- **Tipo:** `ux` (Revision)
- ux: se mejoraron UX de cocina, mesas, reservaciones, servicios

### [0.20.3.0] — 2026-09-23
- **Tipo:** `fix` (Patch)
- fix: mejoras en combos, cocina, reservas, mesas y las variantes en producto personalizado

### [0.20.2.2] — 2026-09-23
- **Tipo:** `chore` (Revision)
- doc: fix de inicio movil v2

### [0.20.2.1] — 2026-09-23
- **Tipo:** `chore` (Revision)
- doc: fix de inicio movil

### [0.20.2.0] — 2026-09-22
- **Tipo:** `fix` (Patch)
- fix: resolviendo conflictos de modales apilados, categorias y subcategorias, porducto custom con variantes y se agregaron planes y panel de suscripciones v2

### [0.20.1.0] — 2026-09-22
- **Tipo:** `fix` (Patch)
- fix: resolviendo conflictos de modales apilados, categorias y subcategorias, porducto custom con variantes y se agregaron planes y panel de suscripciones

### [0.20.0.0] — 2026-09-22
- **Tipo:** `feat` (Minor)
- feat: se mejoro la UX del portal y se implemento mensajes

### [0.19.2.0] — 2026-09-19
- **Tipo:** `fix` (Patch)
- fix: se implemento el modulo de proveedores y se corrigieron detalles, incluso de cretido y de formularios COMPLETO

### [0.19.1.0] — 2026-09-17
- **Tipo:** `fix` (Patch)
- fix: se implemento el modulo de proveedores y se corrigieron detalles, incluso de cretido y de formularios

### [0.19.0.0] — 2026-09-17
- **Tipo:** `feat` (Minor)
- feat: se implemento el modulo de proveedores

### [0.18.2.0] — 2026-09-15
- **Tipo:** `fix` (Patch)
- fix:correccion de detalles de registro

### [0.18.1.0] — 2026-09-15
- **Tipo:** `fix` (Patch)
- fix:mejoras en interascción

### [0.18.0.0] — 2026-09-10
- **Tipo:** `feat` (Minor)
- feat:se mejoraron las interfaces de usuario poniendo un drawer y corrigiendo la cuestion del mapa y notificaciones, se mejoro el wizard, no se si todos o solo el de producto ya debe de haber notificaciones push

### [0.17.2.0] — 2026-09-10
- **Tipo:** `fix` (Patch)
- fix: corrigiendo las interfaces moviles y que agarre bien la devolucion

### [0.17.1.0] — 2026-09-09
- **Tipo:** `fix` (Patch)
- fix:se modifico el producto custom y el boton toPay

### [0.17.0.0] — 2026-09-08
- **Tipo:** `feat` (Minor)
- feat: se agregaron secciones de acomodo de mesa y se corrigieron detalles

### [0.16.1.0] — 2026-09-07
- **Tipo:** `fix` (Patch)
- fix:se implemento la ventana de reservacion de mesas

### [0.16.0.0] — 2026-09-04
- **Tipo:** `feat` (Minor)
- feat:se mejoro diseño y se agregaron los wizard

### [0.15.1.0] — 2026-09-02
- **Tipo:** `fix` (Patch)
- fix: se sigue modificando la nueva version con los negocios, se agrego algo de estilo movil

### [0.15.0.0] — 2026-09-01
- **Tipo:** `feat` (Minor)
- feat: se agregaron funciones y todo para restaurante, venta de prodcuto construido, mesas y reportes, pero falta más implementeacion

### [0.14.0.0] — 2026-08-31
- **Tipo:** `feat` (Minor)
- feat: se agrego sistema de credito a clientes. Ademas servira como checkpoint porque se expandira el sistema a MAS NEGOCIOS COMO NEVERIAS y RESTAURANTES con wizards

### [0.13.4.0] — 2026-08-31
- **Tipo:** `fix` (Patch)
- fix: modificacion del .dockerignore

### [0.13.3.0] — 2026-08-31
- **Tipo:** `fix` (Patch)
- fix: pickers agregados al crud config

### [0.13.2.0] — 2026-08-29
- **Tipo:** `fix` (Patch)
- fix: correccion de error de promociones 2

### [0.13.1.0] — 2026-08-29
- **Tipo:** `fix` (Patch)
- fix: correccion de error de promociones

### [0.13.0.0] — 2026-08-28
- **Tipo:** `feat` (Minor)
- feat: buscadores en catalagos POS, progressBar de progresos de promos, banner notificacion de promociones en ticket, version en header POS, fix query publications portal home

### [0.12.6.0] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix: se resolvio los PDF ya se visualizan, hay que mejorar el diseño del formato y crear más reportes

### [0.12.5.0] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix: se resolvieron que no aplica promociones en el POS y en el portal, politicas de envio

### [0.12.4.0] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix:se agrego pie y logo al ticket y correxion de politicas, ademas guardamos para ver una implementacion de impeccable

### [0.12.3.1] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix: agregar logo y pie de ticket al recibo y PDF, fixear tipo ticketFooter en store

### [0.12.3.0] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix:se mejoror el diseño del dialog de devolución y que ligue correctamente las politicas de envio
### [0.12.2.1] — 2026-08-28
- **Tipo:** `ux` (Revision)
- ux: se mejoro los permisos y las promos con notificaciones

### [0.12.2.0] — 2026-08-28
- **Tipo:** `fix` (Patch)
- fix: se corrgiieron detalles de la edicion del producto para que actualice productos cartesianos y los usuarios se les asigne todos los roles creados segun su empresa y los globales

### [0.12.1.0] — 2026-08-27
- **Tipo:** `fix` (Patch)
- fix: se corrgiieron detalles de los formularios para que saliera el icono correcto, y botones para la parte de Devoluciones y cambios

### [0.12.0.1] — 2026-08-27
- **Tipo:** `chore` (Revision)
- se hicieron cambios de los inputs a los correctos, y se agrego horario quebrado al horario y componente

### [0.12.0.0] — 2026-08-27
- **Tipo:** `feat` (Minor)
- feat(schedule-editor): real-time legend + TimePicker component

### [0.11.1.1] — 2026-08-27
- **Tipo:** `chore` (Revision)
- semodifco el Dockerfile para que funcione

### [0.11.1.0] — 2026-08-27
- **Tipo:** `fix` (Patch)
- fix(deploy): remove duplicate CMD in Dockerfile + fix 'module' variable name

### [0.11.0.1] — 2026-08-26
- **Tipo:** `ui` (Revision)
- ui: mejora de diseños y detalles corregidos de los iconos en los inputs

### [0.11.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(crud-form): refactor to use standardized components

### [0.10.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(switch-field): optional icon prop for inline icon+label pattern

### [0.9.1.0] — 2026-08-26
- **Tipo:** `fix` (Patch)
- fix(inputs): md:pl-9 on all Input with leftIcon/leftAddon for desktop consistency

### [0.9.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(menus): icon preview in combobox, create permissions, SwitchField component

### [0.8.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(Dockerfile): DB_RESET=true env var for conditional db reset

### [0.7.0.4] — 2026-08-26
- **Tipo:** `chore` (Revision)
- se agrego el flujo de devoluciones y cambios, correxion de errores de formulario, y se intenta unificar los inputs, vamos a resetear la BD

### [0.7.0.3] — 2026-08-26
- **Tipo:** `docs` (Revision)
- docs(Dockerfile): clarify db reset is manual, not automatic

### [0.7.0.2] — 2026-08-26
- **Tipo:** `chore` (Revision)
- chore: add db:reset script (force-reset + seed)

### [0.7.0.1] — 2026-08-26
- **Tipo:** `refactor` (Revision)
- refactor(forms): standardize all form inputs with InputGroupField + icons + validation

### [0.7.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(address): reusable AddressField component with GPS everywhere

### [0.6.0.0] — 2026-08-26
- **Tipo:** `feat` (Minor)
- feat(schedule): reusable ScheduleEditor component + structured branch hours

### [0.5.2.0] — 2026-08-26
- **Tipo:** `fix` (Patch)
- fix(products): delete FK cleanup + identical create/edit form

### [0.5.1.0] — 2026-08-26
- **Tipo:** `fix` (Patch)
- fix(crud): nested dialogs close only inner, not all parents

### [0.5.0.0] — 2026-08-25
- **Tipo:** `feat` (Minor)
- feat(returns): sistema completo de devoluciones/cambios

### [0.4.2.1] — 2026-08-25
- **Tipo:** `docs` (Revision)
- docs: se actualizo el Dockerfile para actualizar DB

### [0.4.2.0] — 2026-08-25
- **Tipo:** `fix` (Patch)
- fix(docker): use prisma db push instead of migrate deploy for schema sync

### [0.4.1.1] — 2026-08-25
- **Tipo:** `ui` (Revision)
- ui: se intenta corregir al 100 el inventario, se agregaron campos de politicas de entrega

### [0.4.1.0] — 2026-08-25
- **Tipo:** `fix` (Patch)
- fix(pdf): column overflow + fillColor state leak in reports

### [0.4.0.0] — 2026-08-25
- **Tipo:** `feat` (Minor)
- feat(inventory): DataTable migration + dedup bulk + stock formatting + PDF fixes

### [0.3.0.0] — 2026-08-24
- **Tipo:** `feat` (Minor)
- feat(portal): mejoras en el proceso de pago + corrección del informe PDF pendiente

### [0.2.1.1] — 2026-08-24
- **Tipo:** `ui` (Revision)
- ui: se rediseño la landingPage

### [0.2.1.0] — 2026-08-24
- **Tipo:** `chore` (Revision)
- Inicialización del registro de versiones.
