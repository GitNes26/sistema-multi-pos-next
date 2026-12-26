// Contenido de los flyers por giro. Solo se promete lo que el sistema hace en el tipo de negocio de cada giro
// (ver src/lib/features.ts y src/lib/vertical-modes.ts). El generador es build.mjs.
//
// Formato compacto: tarjetas = [icono de lucide-react, título, texto corto, viñetas del flyer detallado]
//                   filas    = [título, detalle, etiqueta, true si la etiqueta va en verde]

/* ── Bloques comunes ─────────────────────────────────────────────── */
const sales = ["ChartColumn", "Reportes y ganancias", "Sabes cuánto vendes y cuánto ganas.", ["Ventas, caja, gastos y ganancias", "Filtros por sucursal, empleado y periodo", "Exporta en PDF o Excel"]]
const team = ["Users", "Equipo y nómina", "Cada quien con su acceso.", ["Roles y permisos por persona", "Número y PIN en equipos compartidos", "Comisiones y recibos de nómina (no fiscal)"]]
const branches = ["Building2", "Una o varias sucursales", "Todo desde una sola cuenta.", ["Existencias y ventas por sucursal", "Un mismo catálogo para todas", "Tu logo y tus colores"]]
const purchases = ["Truck", "Compras y proveedores", "Compra con orden y sin sorpresas.", ["Cotizaciones y órdenes de compra", "Recepción que sube el inventario", "Proveedor preferido por producto"]]
const promos = ["BadgePercent", "Promociones", "Para mover lo que quieras mover.", ["Descuentos, 2x1 y cupones", "Por producto, categoría o cliente", "Publicaciones programadas en tu portal"]]
const stock = (title, short, first) => ["Package", title, short, [first, "Aviso cuando llega al mínimo", "Conteos físicos y movimientos registrados"]]

const caja = ["Banknote", "Caja y corte", "Cuadra al final del turno.", ["Apertura y cierre con lo que debe haber", "Pagos combinados o divididos", "Retiros y gastos registrados"]]
const ticket = ["Receipt", "Ticket y WhatsApp", "Impreso o al celular del cliente.", ["Ticket de 58 u 80 mm con tu logo", "Envío por WhatsApp o PDF", "Reimpresión cuando haga falta"]]
const returns = ["Undo2", "Devoluciones y cambios", "Con control y sin pleitos.", ["Dinero, cupón, puntos o cambio", "Regresa al inventario si aplica", "Queda ligada a la venta original"]]
// Cobro de servicios y rentas: desde la orden o mandado al POS con productos.
const serviceCaja = ["Banknote", "Cobro y corte de caja", "Servicio y productos juntos.", ["Cobra en la orden o mándalo al POS", "Pagos combinados o divididos", "Entra al corte de caja"]]
const credit = ["HandCoins", "Crédito a clientes", "El fiado, bien apuntado.", ["Límite y plazo por cliente", "Saldos y abonos al día", "Recordatorios de pago"]]

const account = ["Smartphone", "Como una app", "Sin descargar nada.", ["Se instala desde el navegador", "Con tu logo y tus colores", "Avisos en su teléfono"]]
const orderOnline = ["ShoppingBag", "Pide en línea", "El mismo catálogo y precios de tu caja.", ["Carrito que se conserva y favoritos", "Recoger en tienda o a domicilio", "Horario, cobertura y mínimo claros"]]
const tracking = ["MapPinned", "Sigue su pedido", "Cada etapa, al instante.", ["Estados en vivo", "Mapa con la ruta del repartidor", "Entrega segura con PIN o QR"]]
const payOnline = ["CreditCard", "Paga como prefiera", "En línea o al recibir.", ["Pago en línea al conectar tu pasarela", "Efectivo, tarjeta o transferencia al entregar", "Comprobante en su cuenta"]]
const myCredit = ["Wallet", "Su crédito a la vista", "Sin llamadas para preguntar.", ["Saldo y adeudos", "Historial de abonos", "Historial de compras"]]

const retailOps = [
  ["ScanBarcode", "Punto de venta táctil", "Cobra en segundos.", ["Lector de códigos o búsqueda rápida", "Venta a granel con báscula", "Favoritos: lo más vendido a un toque"]],
  caja, ticket, credit, returns,
  ["Bike", "Pedidos y reparto", "Surte y entrega con orden.", ["Lista de surtido con fotos", "Repartidor con mapa y PIN", "Se convierte en venta sin recapturar"]],
]
const retailPortal = [orderOnline, ["ListChecks", "Listas de compra", "Arma una lista y la repite.", ["Listas guardadas por cliente", "Direcciones con pin en el mapa", "Vuelve a pedir lo de siempre"]], tracking, payOnline, myCredit, account]

const foodOps = [
  ["Blocks", "Arma cada platillo", "Tamaños, extras e ingredientes.", ["Constructor con opciones y precios", "Notas por platillo", "Combos y paquetes"]],
  ["ChefHat", "Pantalla de cocina", "La comanda llega sola.", ["Comandas en vivo con tiempos", "Aviso cuando está listo", "Lo enviado no se quita sin supervisor"]],
  caja,
  ["SplitSquareHorizontal", "Cuentas y propinas", "Divide sin enredos.", ["Cuenta por persona o pagos divididos", "Propina aparte de la venta", "Efectivo, tarjeta y transferencia"]],
  ["Bike", "Para llevar y domicilio", "Pedidos con seguimiento.", ["Tablero de pedidos en vivo", "Repartidor con mapa y PIN", "Se convierte en venta sin recapturar"]],
  ticket,
]
const foodPortal = [
  ["QrCode", "Menú digital con QR", "Escanea y ve el menú.", ["Siempre con precios al día", "Fotos y opciones de cada platillo", "Pide desde la mesa"]],
  orderOnline, tracking,
  ["Stamp", "Tarjeta de visitas", "Premia a quien regresa.", ["Ejemplo: el 5.º gratis", "Avance visible en su celular", "Cupones y promociones"]],
  payOnline, account,
]

const foodAdmin = (menu) => [["Utensils", "Tu menú ordenado", menu, ["Categorías, tamaños y extras", "Recetas que descuentan insumos", "Fotos y precios por variante"]], stock("Insumos bajo control", "Sabes qué falta antes del turno.", "Existencias por sucursal"), purchases, sales, team, promos]

const serviceAdmin = (catalog, extra) => [["ClipboardList", "Servicios y productos", catalog, ["Precio y duración de cada servicio", "Venta de productos en el mismo ticket", "Carga tu catálogo desde Excel"]], extra, sales, team, ["Stamp", "Fidelidad y membresías", "Haz que regresen.", ["Tarjeta de visitas", "Paquetes prepagados", "Membresías con cuota fija"]], branches]

const myAppointments = ["CalendarPlus", "Agenda desde su celular", "Sin llamadas ni mensajes.", ["Elige servicio, día y hora", "Con o sin preferencia de quién atiende", "Ve y cancela sus próximas citas"]]
const liveService = (what) => ["Activity", "Avance en vivo", what, ["Ve la etapa en la que va", "Aviso cuando está listo", "Historial de servicios anteriores"]]
const servicePortalRest = [["Stamp", "Sus premios", "Visitas, paquetes y membresía.", ["Cuántas visitas lleva", "Servicios que le quedan", "Cupones y promociones"]], ["ShoppingBag", "Tu catálogo en línea", "Productos y promociones.", ["Precios al día", "Favoritos", "Publicaciones de tu negocio"]], account]
const history = ["History", "Su historial", "Todo en su cuenta.", ["Citas y servicios anteriores", "Sus compras", "Avisos de su negocio"]]

/* ── Giros ───────────────────────────────────────────────────────── */
export const GIROS = [
  {
    slug: "ferreteria", name: "Ferreterías", icon: "Hammer", theme: ["#f59e0b", "#1f2937", "#111827", "#fdf8ee", "#fdefcf"],
    admin: { title: "Miles de piezas,<br><em>cada una en su lugar.</em>", lead: "Catálogo, existencias por medida y compras al día, en una o varias sucursales.",
      cards: [["Wrench", "Catálogo grande sin enredos", "Medidas, marcas y presentaciones.", ["Variantes por medida o calibre", "Venta por pieza, metro o kilo", "Carga y actualiza desde Excel"]], stock("Inventario real", "Qué hay, dónde y cuánto.", "Existencias por sucursal y CEDIS"), purchases, ["ArrowLeftRight", "Traslados", "Surte sucursales sin perder piezas.", ["Solicitud, despacho y recepción", "Chofer y vehículo registrados", "Diferencias a la vista"]], sales, team] },
    ops: { title: "Cobra rápido,<br><em>aunque sea por metro.</em>", lead: "Mostrador, granel, crédito a contratistas y reparto a obra.", cards: retailOps,
      mock: ["Mostrador", "Caja 1", [["Tornillo 1/4 × 2", "Caja con 100", "$95"], ["Cable calibre 12", "12.5 m a granel", "$212"], ["Pintura vinílica", "Blanco · 19 L", "$890"], ["Cliente: Constructora", "Venta a crédito", "Crédito", true]]], flow: [["Search", "Buscas", "Nombre, código o escáner"], ["Ruler", "Mides", "Pieza, metro o kilo"], ["Banknote", "Cobras", "Contado o crédito"], ["Truck", "Entregas", "En mostrador u obra"], ["ChartColumn", "Controlas", "Caja e inventario solos"]] },
    portal: { title: "Tu cliente pide<br><em>desde la obra.</em>", lead: "Consulta precios, arma su lista y pide sin dar vueltas.", cards: retailPortal,
      mock: ["Tu ferretería", [["Lista «Obra López»", "14 artículos", "Guardada"], ["Pedido #128", "En camino", "En vivo", true], ["Crédito disponible", "$3,450", "Al día", true]]] },
  },
  {
    slug: "papeleria", name: "Papelerías", icon: "PencilRuler", theme: ["#38bdf8", "#4338ca", "#1e1b4b", "#f1f5ff", "#e0e7ff"],
    admin: { title: "Cientos de artículos,<br><em>cero adivinanzas.</em>", lead: "Sabes qué se vende, qué falta y qué pedir antes del regreso a clases.",
      cards: [["NotebookPen", "Catálogo ordenado", "Colores, tamaños y marcas.", ["Variantes por color o tamaño", "Copias e impresiones como servicio", "Carga y actualiza desde Excel"]], stock("Inventario real", "Nada se agota sin que lo sepas.", "Existencias por sucursal"), purchases, promos, sales, team] },
    ops: { title: "Filas cortas,<br><em>caja clara.</em>", lead: "Escáner, cobro rápido y listas escolares surtidas sin errores.", cards: retailOps,
      mock: ["Mostrador", "Caja 1", [["Cuaderno profesional", "3 × cuadro chico", "$96"], ["Juego geométrico", "1 pieza", "$38"], ["Copias", "25 × carta", "$25"], ["Pedido lista escolar", "Para recoger 5:00 pm", "Listo", true]]], flow: [["ScanBarcode", "Escaneas", "O tocas el favorito"], ["ShoppingBag", "Armas", "Copias y artículos"], ["Banknote", "Cobras", "Con o sin crédito"], ["Receipt", "Entregas", "Ticket o WhatsApp"], ["ChartColumn", "Repones", "Con avisos de mínimo"]] },
    portal: { title: "La lista escolar,<br><em>desde casa.</em>", lead: "Las familias piden en línea y solo pasan a recoger.", cards: retailPortal,
      mock: ["Tu papelería", [["Lista «3.º de primaria»", "18 artículos", "Guardada"], ["Pedido #57", "Se está surtiendo", "En vivo"], ["Para recoger", "Sucursal Centro", "Listo", true]]] },
  },
  {
    slug: "comida-rapida", name: "Lonches, tortas y comida rápida", icon: "Sandwich", theme: ["#facc15", "#b91c1c", "#450a0a", "#fff8ee", "#fee8c8"],
    admin: { title: "Tu puesto,<br><em>con números claros.</em>", lead: "Para puesto, food truck o local: insumos, gastos y ganancia sin libreta.", cards: foodAdmin("Lonches, tortillones, bebidas y extras.") },
    ops: { title: "Que la fila<br><em>avance.</em>", lead: "Toca, arma y cobra desde el celular o una tablet; la orden llega a la plancha.", cards: foodOps,
      mock: ["Comandas", "En plancha", [["Lonche de pierna", "Sin cebolla · con aguacate", "Preparando"], ["Tortillón de asada", "Extra queso", "Preparando"], ["Orden #14 para llevar", "Ana", "Lista", true], ["Refresco 600 ml", "2 piezas", "$40"]]], flow: [["MousePointerClick", "Tomas", "Toca y personaliza"], ["ChefHat", "Preparas", "Comanda en pantalla"], ["BellRing", "Avisas", "Orden lista"], ["Banknote", "Cobras", "Efectivo o tarjeta"], ["ChartColumn", "Cierras", "Corte del día"]] },
    portal: { title: "Piden antes,<br><em>recogen sin fila.</em>", lead: "Comparte tu enlace o QR y recibe pedidos para recoger o a domicilio.", cards: foodPortal,
      mock: ["Tu puesto", [["Lonche especial", "Arma el tuyo", "$75"], ["Pedido #14", "En preparación", "En vivo"], ["Tarjeta de visitas", "4 de 5 sellos", "Casi", true]]] },
  },
  {
    slug: "restaurante", name: "Restaurantes", icon: "UtensilsCrossed", theme: ["#fb923c", "#7c2d12", "#2b0d05", "#fff7f0", "#ffe6d3"],
    admin: { title: "El restaurante<br><em>en un panel.</em>", lead: "Menú, recetas, compras, personal y ganancias, sin hojas sueltas.", cards: foodAdmin("Platillos, bebidas, combos y extras.") },
    ops: { title: "Mesa, cocina y caja<br><em>hablando entre sí.</em>", lead: "El mesero toma la orden, cocina la ve al instante y la cuenta sale completa.",
      cards: [["LayoutGrid", "Plano de mesas", "Libres, ocupadas y por cobrar.", ["Plano del salón o lista", "Varias cuentas por mesa", "Lista de espera y reservaciones"]], ...foodOps.filter((c) => c[1] !== "Para llevar y domicilio")],
      mock: ["Salón", "8 mesas", [["Mesa 4", "3 personas · $540", "En cocina"], ["Mesa 2", "Pidió la cuenta", "Cobrar", true], ["Mesa 7", "Reservada 8:00 pm", "Reserva"], ["Para llevar #22", "Listo para entregar", "Listo", true]]], flow: [["Users", "Llegan", "Mesa o reservación"], ["NotebookPen", "Ordenan", "Mesero o menú QR"], ["ChefHat", "Cocinan", "Pantalla en vivo"], ["Receipt", "Cobras", "Cuenta dividida"], ["ChartColumn", "Analizas", "Qué se vende más"]] },
    portal: { title: "Reservan y piden<br><em>desde su celular.</em>", lead: "Mesa en el plano, menú QR y pedidos a domicilio en la misma cuenta.",
      cards: [["CalendarCheck", "Reserva su mesa", "Elige fecha, hora y lugar.", ["Sobre el plano del local", "También sin crear cuenta", "Confirma o cancela en línea"]], ...foodPortal.slice(0, 5)],
      mock: ["Tu restaurante", [["Reservar mesa", "Sáb · 8:00 pm · 4 personas", "Confirmada", true], ["Menú QR · Mesa 4", "Pide con tu nombre", "Abierto"], ["Tarjeta de visitas", "3 de 5 visitas", "Puntos"]]] },
  },
  {
    slug: "cafeteria-neveria", name: "Cafeterías, neverías y postres", icon: "IceCreamCone", theme: ["#f472b6", "#6d28d9", "#2e1065", "#fdf4fb", "#fbe3f3"],
    admin: { title: "Sabores, tamaños<br><em>y todo cuadrado.</em>", lead: "Controla insumos, costos y ganancia de cada producto.", cards: foodAdmin("Bebidas, helados, postres y toppings.") },
    ops: { title: "Cada antojo,<br><em>tal como lo piden.</em>", lead: "Constructor con sabores y toppings, barra o cocina y cobro en segundos.", cards: foodOps,
      mock: ["Barra", "En vivo", [["Frappé moka grande", "Leche deslactosada", "Preparando"], ["Nieve doble", "Limón y mango · chamoy", "Preparando"], ["Orden de Luis", "Crepa de cajeta", "Lista", true], ["Café americano", "Chico", "$32"]]], flow: [["MousePointerClick", "Eligen", "Tamaño y sabores"], ["ChefHat", "Preparas", "Orden en pantalla"], ["BellRing", "Llamas", "Por su nombre"], ["Banknote", "Cobras", "Con propina"], ["Stamp", "Regresan", "Tarjeta de visitas"]] },
    portal: { title: "Su favorito,<br><em>a un toque.</em>", lead: "Menú digital, pedidos y tarjeta de visitas en el celular.", cards: foodPortal,
      mock: ["Tu cafetería", [["Arma tu frappé", "Tamaño, leche y extras", "$58"], ["Pedido #31", "Listo para recoger", "Listo", true], ["Tarjeta de visitas", "4 de 5 sellos", "Casi", true]]] },
  },
  {
    slug: "barberia-estetica", name: "Estéticas y barberías", icon: "Scissors", theme: ["#e6b34c", "#7c4a12", "#17111f", "#f8f4ee", "#f7ebd4"],
    admin: { title: "Tu salón<br><em>bajo control.</em>", lead: "Servicios, equipo, comisiones y clientela en un solo lugar.", cards: serviceAdmin("Cortes, color, barba y productos.", stock("Productos en venta", "Ceras, shampoos y tintes al día.", "Existencias por sucursal")) },
    ops: { title: "Agenda llena,<br><em>sin empalmes.</em>", lead: "Citas por persona y por silla, turnos en pantalla y cobro en segundos.",
      cards: [["CalendarDays", "Agenda", "Por persona y por silla.", ["Duración por servicio", "Confirma y reprograma", "Registra la llegada", "Cambios y cancelaciones con PIN"]], ["Armchair", "Sillas y turnos", "Quién sigue y en qué silla.", ["Sillas libres u ocupadas", "Pantalla de turnos para la sala", "Aviso al quedar listo"]], ["UserCheck", "Asignación de personal", "Cada servicio a quien lo hace.", ["Servicios por empleado", "Con o sin preferencia del cliente", "Comisiones desde las ventas"]], serviceCaja, ticket, ["ShieldCheck", "Garantía de servicio", "Retoques con reglas claras.", ["Condiciones y vigencia", "Queda en el ticket", "Se aplica sin discutir"]]],
      mock: ["Agenda de hoy", "3 sillas", [["10:00 · Carlos M.", "Corte y barba · Luis", "Llegó", true], ["11:00 · Andrea R.", "Tinte · Sofía", "Confirmada"], ["12:30 · Jorge P.", "Corte clásico · Luis", "En línea"], ["Turno #4", "Silla 2 · En la silla", "En curso"]]], flow: [["CalendarPlus", "Agendan", "En línea o en mostrador"], ["UserCheck", "Llegan", "Registras y asignas"], ["Scissors", "Atienden", "Turnos en pantalla"], ["Receipt", "Cobras", "Ticket o WhatsApp"], ["Heart", "Regresan", "Visitas y premios"]] },
    portal: { title: "Reservan su cita<br><em>sin llamarte.</em>", lead: "Desde su celular, a cualquier hora, y siguen su turno en vivo.", cards: [myAppointments, liveService("Sabe cuándo le toca."), ...servicePortalRest, history],
      mock: ["Tu barbería", [["Nueva cita", "Corte y barba · 5:00 pm", "Confirmada", true], ["Mi turno", "En la silla", "En vivo"], ["Tarjeta de visitas", "4 de 5 cortes", "Casi", true]]] },
  },
  {
    slug: "autolavado", name: "Autolavados", icon: "Car", theme: ["#22d3ee", "#0369a1", "#06243f", "#eef8fc", "#dcf1fb"],
    admin: { title: "Cada auto<br><em>deja cuentas claras.</em>", lead: "Autos atendidos, ventas, comisiones y membresías, estés o no en el local.", cards: serviceAdmin("Lavados, encerado, detallado y accesorios.", stock("Insumos y accesorios", "Jabón, cera y aromatizantes.", "Existencias por sucursal")) },
    ops: { title: "Cada auto,<br><em>bajo control.</em>", lead: "Qué vehículo está en cada bahía, en qué etapa va, quién lo lava y dónde están sus llaves.",
      cards: [["ListChecks", "Órdenes por etapas", "Recibido, lavando, secado, listo.", ["Tú defines las etapas", "Se avanza con un toque", "Hora prometida", "Cambios y cancelaciones con PIN"]], ["CarFront", "Ficha del vehículo", "Cliente, placas e historial.", ["Varios autos por cliente", "Llavero o gancho de las llaves", "Indicaciones al recibir"]], ["Camera", "Revisión con fotos", "Golpes y detalles, documentados.", ["Listas de revisión", "Fotos al recibir", "Menos reclamos"]], ["MonitorPlay", "Bahías y turnos", "Lo ve todo el local.", ["Bahías libres u ocupadas", "Pantalla de turnos para la TV", "Placa enmascarada"]], serviceCaja, ["ShieldCheck", "Garantía por lluvia", "Reglas claras en el ticket.", ["Condiciones y vigencia", "Se aplica sin discutir", "Queda registrada"]]],
      mock: ["Tablero del día", "3 bahías", [["Sentra · ABC-123", "Bahía 1 · Lavado completo", "Lavando"], ["CR-V · XYZ-789", "Bahía 2 · Encerado", "Secado"], ["Pick-up · JKL-456", "Lavado básico", "Listo", true], ["Jetta · MNP-321", "En espera", "En fila"]]], flow: [["CarFront", "Recibes", "Placas, llaves y fotos"], ["LayoutGrid", "Asignas", "Bahía y lavador"], ["Droplets", "Lavan", "Etapas en vivo"], ["BellRing", "Avisas", "«Tu auto está listo»"], ["Receipt", "Cobras", "Ticket o WhatsApp"]] },
    portal: { title: "Ve su carro<br><em>sin preguntar.</em>", lead: "Agenda su lavado y sigue cada etapa desde el celular.", cards: [myAppointments, liveService("Sabe cómo va su auto."), ["Car", "Sus vehículos", "Registrados una sola vez.", ["Placas, marca y color", "Recepción más rápida", "Historial por auto"]], ...servicePortalRest],
      mock: ["Tu autolavado", [["Versa gris · ABC-123", "Secado y detalle", "En vivo"], ["Nueva cita", "Sábado · 10:00", "Confirmada", true], ["Membresía", "Quedan 3 lavados", "Activa", true]]] },
  },
  {
    slug: "taller-mecanico", name: "Talleres mecánicos", icon: "Wrench", theme: ["#fb7185", "#334155", "#0f172a", "#f4f6f9", "#e8ecf3"],
    admin: { title: "Refacciones y mano de obra,<br><em>bien cobradas.</em>", lead: "Inventario de refacciones, compras, mecánicos y ganancias en orden.", cards: serviceAdmin("Servicios, mano de obra y refacciones.", stock("Refacciones", "Aceite, filtros y balatas al día.", "Existencias por sucursal")) },
    ops: { title: "Cada vehículo,<br><em>con su historia.</em>", lead: "Sabes qué auto está en cada rampa, en qué va y quién lo trae.",
      cards: [["ClipboardList", "Órdenes de servicio", "Etapas que tú defines.", ["Diagnóstico, reparación, listo", "Responsable por orden", "Hora prometida", "Cambios y cancelaciones con PIN"]], ["CarFront", "Ficha del vehículo", "Placas e historial.", ["Qué se le hizo y cuándo", "Indicaciones del cliente", "Llavero identificado"]], ["Camera", "Revisión de ingreso", "Fotos antes de tocarlo.", ["Listas de revisión", "Evidencia de golpes", "Menos reclamos"]], ["CalendarDays", "Citas", "Carga de trabajo ordenada.", ["Por mecánico y lugar", "Duración por servicio", "Aviso de llegada"]], serviceCaja, ["ShieldCheck", "Garantías", "Con vigencia y condiciones.", ["Reglas por servicio", "En el ticket", "Fácil de consultar"]]],
      mock: ["Taller hoy", "4 lugares", [["Tsuru · GTR-552", "Afinación · Rampa 1", "Reparando"], ["Aveo · LPM-204", "Frenos · Rampa 2", "Diagnóstico"], ["Ranger · HD-8831", "Cambio de aceite", "Listo", true], ["March · KSA-019", "Cita 4:00 pm", "Agendado"]]], flow: [["CarFront", "Recibes", "Fotos y llaves"], ["Search", "Revisas", "Diagnóstico"], ["Wrench", "Reparas", "Etapas visibles"], ["BellRing", "Avisas", "Vehículo listo"], ["Receipt", "Cobras", "Mano de obra y piezas"]] },
    portal: { title: "Tu cliente sabe<br><em>cómo va su auto.</em>", lead: "Menos llamadas al taller y más confianza.", cards: [myAppointments, liveService("Cada etapa de la reparación."), ["Car", "Sus vehículos", "Con historial.", ["Placas, marca y color", "Servicios anteriores", "Recepción más rápida"]], ...servicePortalRest],
      mock: ["Tu taller", [["Tsuru · GTR-552", "En reparación", "En vivo"], ["Nueva cita", "Lunes · 9:00", "Confirmada", true], ["Anteriores", "Cambio de aceite", "Entregado"]]] },
  },
  {
    slug: "lavanderia", name: "Lavanderías y tintorerías", icon: "WashingMachine", theme: ["#2dd4bf", "#0f766e", "#042f2e", "#effbf9", "#d5f5f0"],
    admin: { title: "Cada carga,<br><em>cada peso.</em>", lead: "Servicios, insumos, personal y ganancias sin notas perdidas.", cards: serviceAdmin("Por pieza, por servicio o por paquete.", stock("Insumos", "Detergente, suavizante y ganchos.", "Existencias por sucursal")) },
    ops: { title: "Nada se pierde,<br><em>todo tiene folio.</em>", lead: "Recibe, da folio, avanza etapas y entrega a quien corresponde.",
      cards: [["ClipboardList", "Órdenes con folio", "Recibido, lavando, planchado, listo.", ["Tú defines las etapas", "Indicaciones por orden", "Hora prometida", "Cambios y cancelaciones con PIN"]], ["Camera", "Revisión de prendas", "Manchas y detalles anotados.", ["Listas de revisión", "Fotos al recibir", "Menos reclamos"]], ["MonitorPlay", "Pantalla de turnos", "Qué folio está listo.", ["Para mostrador o sala", "En proceso, en espera y listos", "Sin datos del cliente"]], serviceCaja, ticket, ["ShieldCheck", "Garantía de servicio", "Si no quedó, se repite.", ["Condiciones y vigencia", "En el ticket", "Queda registrada"]]],
      mock: ["Órdenes", "Hoy", [["Folio #41", "Edredón matrimonial", "Lavando"], ["Folio #42", "Ropa · 2 cargas", "Secado"], ["Folio #39", "Traje 2 piezas", "Listo", true], ["Folio #43", "12 camisas · planchado", "Recibido"]]], flow: [["Inbox", "Recibes", "Folio e indicaciones"], ["WashingMachine", "Lavan", "Etapas visibles"], ["BellRing", "Avisas", "Ropa lista"], ["Banknote", "Cobras", "Al entregar"], ["ChartColumn", "Controlas", "Caja del día"]] },
    portal: { title: "Sabe cuándo<br><em>pasar por su ropa.</em>", lead: "El cliente sigue su orden y recibe el aviso de listo.", cards: [liveService("Cada etapa de su orden."), myAppointments, ...servicePortalRest, history],
      mock: ["Tu lavandería", [["Orden #41", "Lavando", "En vivo"], ["Orden #39", "Traje 2 piezas", "Lista", true], ["Paquete de 10 cargas", "Quedan 4", "Activo", true]]] },
  },
  {
    slug: "renta-brincolines", name: "Renta de brincolines y mobiliario", icon: "PartyPopper", theme: ["#a3e635", "#0369a1", "#082f49", "#f5faf0", "#e6f5d6"],
    admin: { title: "Sabes qué está<br><em>rentado y cuándo.</em>", lead: "Brincolines, sillas, mesas, carpas, equipo o herramienta, con sus cuentas claras.",
      cards: [["Package", "Catálogo por unidad", "Cada equipo, con su disponibilidad.", ["Unidades disponibles por artículo", "Paquetes para fiestas y eventos", "Fotos y precios por periodo"]], ["ShieldCheck", "Política de renta", "Tus reglas, aplicadas solas.", ["Depósito sugerido", "Cargo por día de retraso", "Minutos de gracia"]], sales, team, purchases, branches] },
    ops: { title: "Cero dobles<br><em>reservaciones.</em>", lead: "Calendario de disponibilidad, depósito, entrega, devolución y cobro.",
      cards: [["CalendarRange", "Calendario", "Lo ocupado y lo libre.", ["Por fecha y periodo", "No deja apartar de más", "Vista de todo el mes", "Cambios y cancelaciones con PIN"]], ["PiggyBank", "Depósito en garantía", "Recibido y devuelto, anotado.", ["Depósito por renta", "Se descuenta si hay daños", "Queda en caja"]], ["ClipboardCheck", "Entrega y devolución", "Con revisión.", ["Lista de revisión", "Fotos del estado", "Cargos por retraso o daño"]], serviceCaja, ticket, ["Gift", "Paquetes", "Vende el evento completo.", ["Brincolín + mesas + sillas", "Precio de paquete", "Disponibilidad de cada pieza"]]],
      mock: ["Calendario", "Sábado", [["Brincolín castillo", "Fam. Ríos · 2 a 8 pm", "Apartado"], ["40 sillas + 5 mesas", "Salón Jardín", "Entregado", true], ["Carpa 3 × 6", "Disponible", "Libre", true], ["Inflable acuático", "Devolución 9:00 am", "Por recibir"]]], flow: [["CalendarPlus", "Apartas", "Fecha y equipo"], ["PiggyBank", "Depósito", "Garantía en caja"], ["Truck", "Entregas", "Con revisión"], ["ClipboardCheck", "Recoges", "Daños o retraso"], ["Receipt", "Cobras", "Saldo y ticket"]] },
    portal: { title: "Tu catálogo<br><em>abierto todo el día.</em>", lead: "Comparte un enlace con fotos, precios y promociones; tú registras el apartado.",
      cards: [["Images", "Catálogo con fotos", "Que elijan antes de escribirte.", ["Fotos y precios", "Paquetes y promociones", "Siempre actualizado"]], ["Megaphone", "Promociones", "Tus fechas y ofertas.", ["Publicaciones programadas", "Cupones", "Avisos en su teléfono"]], ["MessageCircle", "Comprobante por WhatsApp", "Su ticket, a la mano.", ["Envío desde la venta", "PDF con tu logo", "Sin imprimir"]], ["UserRound", "Cuenta de cliente", "Sus datos una sola vez.", ["Sus datos guardados", "Historial de compras", "Saldo de crédito"]], account, payOnline],
      mock: ["Tus rentas", [["Brincolín castillo", "Desde $450", "Ver"], ["Paquete fiesta", "Brincolín + 3 mesas", "Oferta", true], ["Carpa 3 × 6", "$350 por día", "Ver"]]] },
  },
  {
    slug: "boutique", name: "Ropa, calzado y accesorios", icon: "Shirt", theme: ["#f9a8d4", "#9d174d", "#3b0a23", "#fdf2f8", "#fce4f0"],
    admin: { title: "Tallas y colores,<br><em>sin perder una.</em>", lead: "Existencias por variante, compras y ganancias de tu tienda.",
      cards: [["Shirt", "Variantes", "Talla, color y modelo.", ["Precio y código por variante", "Fotos por producto", "Carga desde Excel"]], stock("Inventario por variante", "Qué talla queda y dónde.", "Existencias por sucursal"), purchases, promos, sales, team] },
    ops: { title: "Vende, aparta<br><em>y cambia sin líos.</em>", lead: "Cobro rápido, crédito a clientas y clientes, y cambios con control.", cards: retailOps,
      mock: ["Mostrador", "Caja 1", [["Blusa floral", "Talla M · coral", "$289"], ["Tenis urbano", "Núm. 25 · blanco", "$799"], ["Cambio de talla", "M por G", "Cambio"], ["Cliente frecuente", "Venta a crédito", "Crédito", true]]], flow: [["ScanBarcode", "Escaneas", "Talla y color"], ["Banknote", "Cobras", "Contado o crédito"], ["Receipt", "Entregas", "Ticket o WhatsApp"], ["Undo2", "Cambias", "Con control"], ["ChartColumn", "Repones", "Lo que más sale"]] },
    portal: { title: "Tu aparador,<br><em>en su celular.</em>", lead: "Ven lo nuevo, piden y pagan desde donde estén.", cards: retailPortal,
      mock: ["Tu boutique", [["Nueva colección", "Publicado hoy", "Ver"], ["Pedido #73", "En camino", "En vivo", true], ["Saldo de crédito", "Abono pendiente", "$250"]]] },
  },
]
