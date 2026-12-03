# Rediseño UI/UX de RifaPes 3.0

El rediseño conserva los flujos de negocio y se desarrolla de forma acumulativa en `feature/redisenio-ui-ux`. La rama se creó a partir de `e408b01` y avanzó hasta `e0fd515`, la referencia local de `origin/main` que ya incluía las etapas anteriores y las correcciones posteriores de enlaces públicos.

| Etapa | Alcance | Estado en la rama |
| --- | --- | --- |
| 01 | Estructura global, navegación, encabezado y menú lateral | Incorporada en `d6c747c` |
| 02 | Resumen general | Incorporada en `7424c6c` |
| 03.1 | Biblioteca y listado de rifas | Incorporada en `7424c6c` |
| 03.2 | Administración individual de la rifa | Incorporada en `7424c6c` |
| 04 | Premios | Incorporada en `e408b01` |
| 05 | Números, ventas e historial de operaciones | Implementación local en esta rama. La paginación está en `239ae14`. La aprobación visual y funcional sigue pendiente. |
| 05.1 | Rediseño de operaciones y pagos | Implementada y validada localmente. Pendiente de aprobación visual y funcional. |
| 06–11 | Participantes, reportes, logo Boleto ganador, páginas públicas, sorteo en vivo y validación integral | Pendientes. La etapa 06 requiere aprobación del usuario. |

## Etapa 05 · Números, ventas e historial

- Las ventas y reservas confirmadas muestran un aviso flotante y descartable. El aviso de reserva y los boletos reservados usan el ámbar del panel administrativo. Si hay información de participación en vivo, el aviso conserva el detalle hasta cerrarlo.
- La cuadrícula y su leyenda comparten fondos, textos y bordes por estado. Verde grisáceo identifica disponibles, azul vendidos, ámbar reservados y verde seleccionados. El indicador verde cuenta la selección actual. Sus números siguen disponibles hasta confirmar la operación.

- El inventario y el resumen de asignación ocupan dos columnas en escritorio. El resumen se mantiene visible al desplazar la cuadrícula mientras el panel muestra contenido breve. Los formularios se desplazan con la página. En móvil y tablet la vista es vertical. Un acceso junto a la cuadrícula muestra la cantidad seleccionada y el total cotizado, y lleva al resumen sin cubrir los campos.
- El inventario muestra total, disponibilidad, ventas y reservas. La búsqueda admite el número con sus ceros iniciales. Los filtros indican cuántas selecciones quedan fuera del resultado o en otra página. La densidad compacta o ampliada se guarda en el navegador. Cada página monta hasta 100 celdas y las celdas se memoizan. La selección manual admite retirar un número o limpiar toda la selección. La asignación aleatoria queda como una posible mejora futura.
- La asignación conserva el selector de participantes y el flujo de venta o reserva. El resumen desglosa la respuesta de `cotizar_compra`, incluidas las unidades a precio individual y las ofertas aplicadas. La confirmación de alta aparece tras la respuesta del servidor. El cobro se registra desde el detalle con el formulario de abonos existente.
- Las operaciones muestran participante, estado, fecha, importe disponible y hasta cinco números en la vista inicial. El detalle se abre en la fila y reúne los números completos, el precio histórico si consta, pagos, boleto y las acciones permitidas. El progreso utiliza los importes existentes y se oculta tras una baja. Las ofertas históricas verificables se consultan a demanda mediante `fuentes_comerciales_reportes`, con una consulta compartida por rifa y versión de datos. Las operaciones heredadas muestran los importes que se pueden acreditar.
- Componentes principales: [operaciones](../src/operaciones.tsx), [inventario](../src/inventario-operaciones.tsx) y [estilos](../src/operaciones.css). Se reutilizan el [selector de participantes](../src/seleccion-persona.tsx), [Formulario y Campo](../src/controles.tsx), el [resumen de compra](../src/ofertas.tsx) y los [abonos](../src/pagos.tsx).

## Etapa 05 · Paginación del historial de operaciones

- **Total**, **Ventas**, **Reservas**, **Cancelados** y **Anulados** muestran el total de operaciones de la rifa para su categoría. El pie indica el intervalo visible y el total que coincide con la categoría y la búsqueda.
- La vista muestra 10 operaciones por defecto y guarda la elección en el navegador mediante `localStorage`. La etapa 05.1 actualiza las opciones del selector.
- La búsqueda cubre todo el historial por nombre, teléfono disponible o número asociado. Admite nombres sin tildes, números con ceros a la izquierda y teléfonos con separadores. Cambiar la categoría, la búsqueda o el tamaño lleva a la primera página.
- El historial se ordena por fecha de registro o cambio de estado, de la más reciente a la más antigua. Los empates se resuelven por tipo de registro e identificador de venta, reserva o ajuste.
- Los botones de primera página, anterior, página numerada, siguiente y última tienen nombres accesibles. La página actual se identifica en verde y con `aria-current`. Los puntos suspensivos indican saltos. Los controles de navegación aparecen cuando hay más de una página.
- Ventas, reservas, cancelaciones, anulaciones y ajustes reutilizan la recarga existente. La vista mantiene la categoría, el término y la página si esta sigue disponible. Si desaparece, muestra la última página disponible.

## Etapa 05.1 · Operaciones y pagos

- Las tarjetas forman un acordeón. La cabecera identifica al participante, el saldo cuando corresponde, la fecha, el estado y hasta cuatro números visibles. Las reservas y los ajustes conservan sus estados comerciales.
- El panel abierto muestra precio total, total abonado, saldo y progreso. Abonos, historial, detalles y acciones de baja se abren a demanda. La tabla conserva importes, fecha de Perú, referencias y saldos históricos. Las devoluciones permanecen en el detalle y sus acciones siguen disponibles según el estado.
- El borrador del abono se conserva al cambiar de operación, filtro o página dentro del módulo. El formulario ofrece una vista previa y solicita confirmación mediante su botón de registro. Se usa la firma idempotente existente de `confirmar_pago` para conservar el identificador en un reintento del mismo abono.
- Las ventas pagadas con emisión vigente pueden abrir su boleto y acceder al flujo de WhatsApp de **Boletos**, que prepara la imagen y el mensaje con el comprobante agrupado disponible. El alta, las bajas, devoluciones y recargas reutilizan las operaciones actuales.
- La barra de filtros muestra Total en tono neutro, Ventas en verde, Reservas en ámbar y Cancelados y Anulados en rojo. El borde identifica el filtro activo y las etiquetas de pago aparecen en la cabecera de cada operación. El selector ofrece 10, 25 y 50 filas, con 10 por defecto. La preferencia anterior de 20 se adapta a 25.
- En **Números de la rifa**, los cinco indicadores usan una superficie y un borde comunes. El icono y el valor identifican cada estado. La paleta se define en `--numero-*-fondo`, `--numero-*-tinta` y `--numero-*-borde` dentro del inventario. Los cambios visuales de las celdas duran 150 ms y respetan la preferencia de movimiento reducido.

La interfaz del acordeón está en [panel-operacion.tsx](../src/panel-operacion.tsx) y [panel-operacion.css](../src/panel-operacion.css). Los datos y mutaciones se mantienen en [operaciones.tsx](../src/operaciones.tsx). La vista financiera y el formulario reutilizan [pagos.tsx](../src/pagos.tsx). El acceso a WhatsApp reutiliza [boletos.tsx](../src/boletos.tsx).

Pasaron 45 pruebas de interfaz en Edge con Supabase simulado y 50 pruebas de `npm test` con PostgreSQL temporal. Se probaron el acordeón con un borrador activo, una operación de 50 números, el error recuperable y reintento del abono, los filtros después de pagar, el boleto vigente y el acceso a WhatsApp en claro y oscuro. También pasaron la compilación y ESLint al excluir los worktrees locales de `output/`.

### Carga de datos

[`src/datos.ts`](../src/datos.ts) obtiene los datos de Supabase en lotes ordenados de 500 hasta agotar cada fuente. [`src/operaciones.tsx`](../src/operaciones.tsx) combina ventas, reservas y ajustes con sus datos relacionados. La paginación recorta las filas que se renderizan después de ordenar y filtrar. La carga completa sigue disponible para la cuadrícula, los abonos y las acciones de boletos. Los indicadores y reportes mantienen sus propias fuentes.

La descarga inicial crece con los datos consultados. Para rifas de mayor volumen se podrá medir esa carga y evaluar una consulta específica de historial que devuelva filas, total filtrado y contadores por categoría con orden estable y autorización por propietaria. Para reducir tráfico, esa consulta tendría que acompañarse de cargas separadas para las acciones y los datos auxiliares que la pantalla sigue utilizando.

### Validación y entorno

El recorrido [`historial-operaciones.spec.ts`](../pruebas/interfaz/historial-operaciones.spec.ts) usa datos ficticios y solicitudes de Supabase interceptadas. Cubre 0, 1, 10, 11, 68, 500 y 1 001 operaciones, además de búsqueda, categorías, preferencias, teclado, fechas empatadas y cambios posteriores al registro y la baja de operaciones. Los controles usan los colores y el foco del sistema visual en [`src/estilo.css`](../src/estilo.css).

La paginación se incorporó en `239ae14`. Para el rediseño de la etapa 05 pasaron 44 pruebas de interfaz en Edge con Supabase simulado y 50 pruebas de `npm test` con PostgreSQL temporal y CORS. La interfaz se comprobó en inventarios de 100, 150, 500 y 1 000 números y anchos de 320 a 1280 px, con ofertas combinadas, errores de carga y registro, vencimiento en Perú y cotizaciones históricas. También pasaron `npm run build` y ESLint al excluir los worktrees de `output/`.

### Ambiente alojado pendiente

El repositorio conserva el build general de Netlify para enlaces anteriores y documenta Cloudflare Pages como destino principal. La rama de rediseño es local. La rama de producción configurada en el panel de Netlify, la revisión que sirve cada sitio y el proyecto Supabase asignado a un entorno alojado de pruebas quedan por verificar.

Con autorización para publicar la rama de pruebas, habilitar únicamente `feature/redisenio-ui-ux` en Branch Deploys, con valores específicos de esa rama para `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y `VITE_PUBLIC_BASE_URL`. Confirmar que la URL y la clave correspondan a un Supabase independiente con datos ficticios. Configurar Auth y el origen exacto de las Edge Functions de ese proyecto antes de probar boletos, pagos y reservas. Ver [Branch Deploys](https://docs.netlify.com/deploy/deploy-types/branch-deploys/) y [variables por contexto](https://docs.netlify.com/build/environment-variables/overview/).
