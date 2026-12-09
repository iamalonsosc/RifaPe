# Rediseño UI/UX de RifaPes 3.0

Las etapas 01 a 06 se desarrollaron en `feature/redisenio-ui-ux` y se integraron en `origin/main` mediante `11c19e9`. La etapa 07 parte de esa revisión y se desarrolla en `feature/redisenio-reportes-experiencia-publica`.

| Etapa | Alcance | Estado en la rama |
| --- | --- | --- |
| 01 | Estructura global, navegación, encabezado y menú lateral | Incorporada en `d6c747c` |
| 02 | Resumen general | Incorporada en `7424c6c` |
| 03.1 | Biblioteca y listado de rifas | Incorporada en `7424c6c` |
| 03.2 | Administración individual de la rifa | Incorporada en `7424c6c` |
| 04 | Premios | Incorporada en `e408b01` |
| 05 | Números, ventas e historial de operaciones | Implementación local en esta rama. La paginación está en `239ae14`. La aprobación visual y funcional sigue pendiente. |
| 05.1 | Rediseño de operaciones y pagos | Implementada y validada localmente. Pendiente de aprobación visual y funcional. |
| 06 | Centro de gestión de participantes | Implementación local. Consulta y confirmación verificadas en PostgreSQL temporal. Validación en una vista previa de Supabase pendiente. |
| 07 | Reportes e inteligencia comercial | Validación local completada. Revisión manual pendiente. |
| 08–11 | Logo Boleto ganador, páginas públicas, sorteo en vivo y validación integral | Pendientes. |

## Etapa 07 · Reportes e inteligencia comercial

La base `11c19e9` de `origin/main` incorpora las etapas 01 a 06. Reportes ya obtiene una instantánea autorizada mediante `fuentes_reportes`. `finanzas.ts` calcula cierres, movimientos, devoluciones, costos y resultados. `comercial.ts` aporta cotizaciones históricas, modalidades, inventario y simulaciones. Las tablas compartidas alimentan la interfaz y las seis hojas de Excel. Los editores existentes guardan mediante RPC. La etapa reutiliza esos contratos.

### 07.0 · Infraestructura compartida

- Los períodos rápidos usan el día de Lima y mantienen el corte inclusivo existente. Los filtros generales y la pestaña se conservan en memoria al salir y regresar dentro de la sesión administrativa.
- Se reutilizan `Campo`, `Paginacion` y `Ventana`. Las tablas paginan 10, 20 o 50 registros, alinean importes y ocultan columnas de identificadores. Los detalles de operación y participante se abren en un panel lateral que ocupa toda la pantalla en móvil.
- Las pruebas de conciliación existentes fijan la referencia en S/ 40 de ingresos netos y S/ 8 de ganancia proyectada. El corte al 30 de noviembre devuelve S/ 50 comprometidos, S/ 20 netos y S/ 30 pendientes. El caso comercial de 100 números registra S/ 925 netos, S/ 575 de ganancia y 62.16 % de margen.

### 07.1 · Resumen

- El balance muestra seis indicadores al corte, distribución de inventario, avance de cobranza y comparación de ingresos e inversión. El avance sale de las obligaciones vigentes, el gráfico de rentabilidad usa el neto y los movimientos mantienen su alcance por fecha efectiva.
- El balance por rifa abre un detalle con acceso a la ficha. Las estadísticas y las referencias, modalidades y ofertas históricas permanecen disponibles en acordeones. Los importes provienen de `calcularReporte` y `calcularComercial`.

### 07.2 · Participantes

- La vista consolidada agrupa por identificador de persona. Al cambiar a Por rifa, cada participación mantiene sus números y su cotización. El estado de pago usa los compromisos vigentes y el neto de esas obligaciones. El pago neto histórico y las devoluciones pendientes conservan su alcance.
- La tabla presenta hasta seis números por rifa y abre el detalle comercial, el perfil de la etapa 06 y el historial original de operaciones. Los indicadores, promedios y ranking se calculan sobre el alcance completo, con paginación independiente para la consulta y el ranking.

### 07.3 · Ventas y reservas

- Los indicadores miden operaciones vigentes e importes pactados al corte. El historial conserva tipos, estados, modalidades y cotizaciones. El detalle por número deja sin importe los repartos analíticos que carecen de valor pactado individual. Excel conserva esos repartos identificados por su origen.
- La consulta distingue estado comercial, estado del pago y emisión. Al convertir una reserva con boleto, el registro de venta reasigna el boleto existente a su detalle mediante `registrar_venta_interna` de la migración 22. Una venta vigente con ese boleto puede conservar saldo mientras cobra. La emisión explícita histórica también admitía ventas vigentes con saldo. Estos caminos explican combinaciones válidas, pero el caso de una fila real requiere contrastar emisión, vínculo a reserva, pagos efectivos y corte con datos autorizados. Se conservan los registros y reglas de emisión.

### 07.4 · Pagos y abonos

- Los indicadores y gráficos usan las fechas efectivas de pagos y salidas. Las devoluciones pendientes conservan su corte acumulado. La evolución agrupa por día de Lima, semana desde el lunes o mes, usando las fechas con actividad.
- El historial permite buscar referencias y abre el movimiento y su operación original. Solo muestra el saldo histórico obtenido por el cálculo existente. El acuerdo y los desembolsos usan el control de devoluciones y las RPC ya existentes. El nombre del responsable se muestra cuando coincide con la administradora identificada por la consulta.

### 07.5 · Ganadores

- Las tarjetas y la tabla consultan premios al corte y resultados oficiales del período. Los ganadores se cuentan por persona y el análisis de premios múltiples lista cada resultado. Las fotos y el tipo de sorpresa reutilizan `vw_premios_rifa`. El filtro de principales requiere una clasificación registrada. Las fuentes vigentes carecen de ese dato y la prioridad del boleto tiene su propia finalidad.
- El historial muestra las extracciones almacenadas, con la fecha efectiva de cada una. La regla de la ficha se presenta para la consulta actual. El acceso a Boletos exige una emisión vigente vinculada al número y a la operación histórica identificada por el resultado.

### 07.6 · Rentabilidad

- El balance consolidado conserva el margen calculado sobre importes totales y compara ingresos, inversión y rentabilidad por rifa. Las fichas reutilizan las fotos autorizadas y conservan los editores de costos y gastos.
- Los supuestos de ventas y cobranza añaden al cálculo vigente la fracción de deuda esperada y descuentan los gastos estimados. Con 100 % de cobranza y sin gastos futuros, la ganancia potencial coincide con la fórmula anterior. Los escenarios son temporales y el simulador mixto conserva su cálculo por modalidad.
- El punto de equilibrio se abre por separado. La consulta indica si existe inversión conocida, si la cobranza puede cubrirla y si la disponibilidad admite recuperar el faltante. Un precio cero con inversión por recuperar devuelve una cantidad indeterminada y un escenario inalcanzable.

### 07.7 · Excel

- El reporte completo conserva las seis hojas originales y permite elegir una combinación de ellas. Pestaña actual reutiliza el conjunto filtrado de la vista antes de paginar. Las hojas identifican el alcance y mantienen cotizaciones, detalles por número y escenarios comerciales etiquetados como simulaciones.
- La exportación normal oculta identificadores técnicos. Una opción desactivada por defecto habilita columnas de auditoría. Los importes conservan formato numérico, las fechas usan Lima y los números y referencias se escriben como texto para preservar ceros iniciales y evitar interpretar fórmulas.

### 07.8 · Conciliación y revisión

Se ejecutó el mismo caso de referencia sobre una copia exacta de `11c19e9` y sobre el rediseño con Playwright y Supabase simulado. Los importes se contrastaron en la interfaz, mediante las funciones de cálculo y en las celdas exportadas.

| Conjunto de prueba | Base | Etapa 07 |
|---|---|---|
| Balance general | S/ 40.00 netos y S/ 8.00 de ganancia proyectada | S/ 40.00 netos y S/ 8.00 de ganancia proyectada |
| Corte al 30 de noviembre en Lima | S/ 50.00 comprometidos, S/ 20.00 netos y S/ 30.00 pendientes | S/ 50.00 comprometidos, S/ 20.00 netos y S/ 30.00 pendientes |
| Rifa de 100 números | 99 vendidos, S/ 925.00 netos, S/ 575.00 de ganancia y margen de 62.16 % | 99 vendidos, S/ 925.00 netos, S/ 575.00 de ganancia y margen de 62.16 % |

El caso de volumen verifica que los importes y las hojas se generan sobre todos los movimientos, mientras la interfaz pagina 10, 20 o 50 registros y permite buscar más allá de la página actual. La matriz visual recorre las seis pestañas a 320, 768, 1024 y 1440 px en ambos temas. Las pruebas cubren el cierre con Escape y retorno de foco, la recuperación de la consulta, el historial con 55 números, el reintento de carga y la separación entre dinero real y simulaciones.

Pasaron 51 pruebas de `npm test` con PostgreSQL temporal y CORS, y los 72 recorridos de `npm run test:interfaz` en Edge con Supabase simulado. El recorrido del Resumen general se repitió en la suite estable tras una navegación que interrumpió la primera ejecución. Pasaron TypeScript y la compilación de Vite, con avisos de tamaño de chunks y directivas de Lucide. ESLint pasó con `npm run lint -- --ignore-pattern 'output/**' --ignore-pattern 'playwright-report/**'`. La ejecución sin esos patrones encuentra otros árboles de trabajo locales bajo `output/`.

La revisión manual queda a cargo del entorno de pruebas autorizado, con Auth, PostgREST, fotos de Storage y apertura del XLSX en Excel. También quedan por contrastar los casos históricos observados en el entorno de origen y por acordar una clasificación explícita de premio principal. Si se incorpora esa clasificación, el esquema y el contrato de lectura deberán revisarse antes de aplicar una migración.

### Mejora 05.2 · Jerarquía visual y cronología de Reportes

- Resumen presenta cuatro indicadores principales, una dona de inventario, avance de cobranza y un bloque de atención. El balance completo y los informes complementarios se abren por separado. Los filtros se concentran en rifa y período, con acceso a estado, fechas y limpieza en **Más filtros**.
- Participantes reutiliza el diálogo nativo y sustituye las tablas del detalle por tarjetas de rifa, números en etiquetas y un historial vertical. Rentabilidad usa cuatro vistas internas para balance actual, equilibrio, proyección y simulación. Los cálculos y valores de los escenarios proceden de los módulos existentes.
- La presentación ordena por la fecha del evento antes de paginar. Usa `fecha_venta` o `fecha_creacion` para el alta, `fecha_cambio` para conversiones y `fecha_cancelacion` o `fecha_cambio` para bajas. Las bajas parciales usan `ajuste_venta.fecha`. Los cobros usan `fecha_pago` y las devoluciones usan `fecha_efectiva` o `fecha_devolucion`. Los ganadores se ordenan por `fecha_resultado` y las extracciones por `fecha_extraccion`. Los cambios de gasto y los acuerdos de devolución usan `fecha_registro`. Las fechas se comparan como instantes y se muestran en Lima. Los empates usan la clave interna y las fechas desconocidas se muestran al final.
- Las seis hojas de Excel conservan sus registros y contratos de exportación. La tabla compartida de bajas aplica la misma cronología en pantalla y en el XLSX. El rediseño usa CSS, SVG, Lucide y los componentes del módulo.
- La compilación local registró 25.81 kB gzip para el paquete de Reportes en `843a961` y 27.53 kB gzip después del ajuste. El paquete de Excel mantuvo 3.17 kB gzip. Los casos de referencia conservan las cifras de la conciliación y las simulaciones producen los mismos resultados para los mismos parámetros.
- Pasaron 51 pruebas con PostgreSQL temporal y CORS, 73 recorridos de interfaz en Edge con Supabase simulado, TypeScript, ESLint y la compilación de Vite. Las seis pestañas se probaron entre 320 y 1920 px en ambos temas. El detalle de participante se comprobó con 55 números y sin desbordamiento horizontal a 360, 390, 768 y 1440 px. ESLint se ejecutó excluyendo los árboles de trabajo locales bajo `output/` y los informes de prueba generados.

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

## Etapa 06 · Centro de gestión de participantes

| Subetapa | Implementación |
| --- | --- |
| 06.1 Directorio | Indicadores globales, filtros combinables, búsqueda por nombres y teléfono, orden estable y paginación de 10, 20 o 50. Se conserva el contexto al volver del perfil. |
| 06.2 Perfil | Resumen, rifas y números, pagos, premios y recordatorios. Operaciones largas expandibles, movimientos históricos y apertura directa del acordeón en Números y ventas. |
| 06.3 Premios | Resultados oficiales unidos a la extracción ganadora y su titular congelado, con identificación, imagen o ilustración y premios sorpresa. Las actas que la base conserva tras anular una rifa se muestran con su estado. |
| 06.4 Frecuencia | Clasificación derivada de rifas distintas con compras válidas. Números de una misma rifa y operaciones repetidas cuentan una sola vez para frecuencia. |
| 06.5 WhatsApp | Apertura directa, felicitaciones por premio y uso del flujo de Boletos para compartir el comprobante elegido. |
| 06.6 Coincidencias | Alta y edición, incluidas ventas y reservas, con consulta autorizada completa, revisión por nombre o teléfono y elección de la persona existente. |
| 06.7 Cobros | Reservas sin abonos y reservas convertidas con saldo, filtros de pago, plazo y recordatorio, progreso e indicadores del conjunto filtrado. |
| 06.8 Preparación | Tres plantillas editables, opciones de datos, vista previa, revalidación antes de copiar o abrir WhatsApp y declaración manual separada. |
| 06.9 Historial | Mensaje y saldo fijados al confirmar. Consulta general e individual, advertencia en el día de Lima y reintento con el mismo UUID de solicitud. |
| 06.10 Validación | Suite de regresión y nuevos casos de interfaz con Supabase simulado. Migración y pruebas de autorización, cambios de saldo e idempotencia con PostgreSQL temporal. Quedan la vista previa de Supabase y la aprobación visual y funcional. |

### Datos y decisiones

- [El directorio](../src/datos-participantes.ts) pagina las fuentes autorizadas en lotes de 500 con orden estable. Construye los indicadores con proyecciones compactas, sin una consulta por participante. La fecha de registro procede de `persona.fecha_creacion`. El análisis de escalabilidad local comprende 0, 1, 10, 68, 100, 500, 1 000 y 5 001 personas ficticias. Los boletos, fotografías de premios y movimientos detallados se consultan al abrir el perfil o su historial.
- Los importes vigentes reutilizan `vw_pagos_pendientes` y `cotizar_reserva`. Una venta directa vigente se considera una compra aunque mantenga saldo. Una reserva conservada tras el sorteo que solo se ha convertido para cobrar un abono sigue tratándose como reserva hasta pagarla. Las compras de rifas anuladas quedan fuera de la frecuencia.
- [La migración 27](../supabase/migrations/20261203000100_recordatorios_pago.sql) conserva la reserva como identificador de cobranza durante toda su vida y registra la venta vinculada si existía al confirmar. `vw_cobros_reserva` es de lectura con las políticas de las tablas de origen. `recordatorio_pago` permite la lectura por RLS a la administradora propietaria. Las altas pasan por la RPC autenticada `confirmar_recordatorio_pago`, que valida propietaria, operación y saldo vigente con el bloqueo de la rifa. La fecha de confirmación se genera en PostgreSQL.
- El borrador tras abrir WhatsApp queda en la sesión de la pestaña y asociado a la cuenta para permitir reintentos tras una recarga. El historial se consulta en la base al abrir Participantes. Los mensajes completos se consultan a demanda. La confirmación indica el envío declarado por la administradora.
- La autenticación y PostgREST de un proyecto Supabase alojado siguen pendientes de validación. Cloudflare Pages y el sitio legado de Netlify conservan su configuración en el repositorio. Para probar una vista previa independiente, seguir el [recorrido del README](../README.md#vista-previa-del-centro-de-participantes).

### Archivos entregados

| Área | Archivos |
| --- | --- |
| Centro nuevo | `src/participantes.tsx`, `src/participantes.css`, `src/formulario-persona.tsx`, `src/datos-participantes.ts`, `src/controles-participantes.tsx`, `src/cobros-participantes.tsx`, `src/datos-cobros.ts`, `src/paginacion.tsx` |
| Integración con flujos existentes | `src/main.tsx`, `src/gestion.tsx`, `src/operaciones.tsx`, `src/seleccion-persona.tsx`, `src/datos.ts`, `src/boletos.tsx`, `src/whatsapp.ts` |
| Base de datos y pruebas | `supabase/migrations/20261203000100_recordatorios_pago.sql`, `pruebas/base.test.mjs`, `pruebas/recordatorios.mjs`, `pruebas/interfaz/participantes.spec.ts`, `pruebas/interfaz/flujos.spec.ts` |
| Documentación | `docs/REDISENIO_UI_UX.md`, `ARQUITECTURA.md`, `FUNCIONALIDADES.md`, `CHANGELOG.md`, `PENDIENTES.md`, `README.md` |

Se reutilizan `Campo`, `Formulario`, el diálogo nativo `Ventana`, la navegación de administración, el acordeón de operaciones, las tarjetas de rifa, el selector de envío de Boletos y los estilos de paginación de la etapa 05.

### Evidencia local y pendientes

Pasaron 51 pruebas con `npm test`, incluidas RLS, rechazo de altas directas, dos confirmaciones concurrentes de la misma solicitud, cambio de saldo, conversión y conservación del historial tras pagar. La suite de Edge ejecutó 62 recorridos con Supabase simulado, incluidos 17 del centro de participantes. Se probaron tamaños de 320, 768 y 1280 px, tema claro y oscuro, navegación por teclado y directorios de hasta 5 001 personas. El recorrido general de boletos, ZIP y sorteo pasó con los selectores actualizados para la interfaz de participantes. También pasaron la compilación y ESLint con los worktrees y resultados de prueba excluidos.

Los recorridos en Edge interceptan Auth y las consultas HTTP. PostgreSQL temporal ejecuta las migraciones y persiste filas de prueba durante la suite. La integración de Auth y PostgREST en Supabase alojado, el envío con un teléfono de pruebas y la aprobación visual y funcional siguen pendientes. La etapa 07 requiere autorización.

### Etapa 06.11 · Refinamiento visual

- El directorio comparte una cuadrícula de siete columnas en escritorio. En los anchos reducidos, cada fila se presenta en forma de tarjeta con etiquetas para los valores. Los nombres extensos muestran puntos suspensivos y su texto completo al pasar el cursor. Búsqueda, filtros, orden y paginación conservan los criterios de la etapa 06. «Con reserva» identifica visualmente a una persona con reserva vigente y sin compras adquiridas. Su clasificación de frecuencia conserva el cálculo y los filtros previos.
- El perfil, los cobros, los pagos, los premios y los recordatorios comparten indicadores, formatos de importes, estados vacíos y colores semánticos locales. El perfil muestra las operaciones con bloques de identidad, números, importes y acciones. Los números de boletos se leen de la instantánea real de emisión. Los identificadores técnicos siguen vinculando consultas, operaciones y enlaces. El selector de operaciones del historial usa participante, rifa y fecha como referencia.
- La revisión de `emitir_boletos_reserva`, `vw_boletos_rifa` y el selector original confirmó que una reserva vigente puede tener un comprobante emitido manualmente antes del abono. Al vencer o cerrar, se aplican las restricciones de vigencia existentes, incluidas las reservas conservadas. El perfil ahora exige coincidencia de operación, número, estado de la emisión y estado del grupo. Compartir requiere una emisión vigente para cada número del comprobante agrupado. El perfil distingue «Comprobante de reserva» de «Boleto pagado» y conserva las emisiones anuladas como historial. Los precios, claves, enlaces y reglas de emisión se mantienen. La regla aprobada se detalla en [Funcionalidades](../FUNCIONALIDADES.md#centro-de-participantes).
- El diálogo reutiliza `Ventana`, organiza las plantillas en opciones visibles y mantiene accesibles sus botones mientras se desplaza la edición. La burbuja de vista previa refleja el texto y las opciones en tiempo real. Copiar y abrir WhatsApp conservan la revalidación del cobro y la confirmación manual posterior.

El recorrido de pruebas de escritorio, tablet y móvil se ejecuta en Edge con Auth y HTTP simulados. El chequeo de reglas usa PostgreSQL temporal. Sigue pendiente la revisión alojada con el Supabase de pruebas descrito en el README.

Los cambios de interfaz están en `src/participantes.tsx`, `src/participantes.css`, `src/controles-participantes.tsx` y `src/cobros-participantes.tsx`. Se amplían las lecturas en `src/datos-participantes.ts` y `src/datos-cobros.ts`. El encabezado opcional de `Ventana` en `src/controles-financieros.tsx` reutiliza su diálogo nativo. La regresión dedicada está en `pruebas/interfaz/participantes.spec.ts`.

La regresión completa pasó 72 recorridos de Edge y las pruebas de Node con PostgreSQL temporal pasaron 51. Se comprobó la alineación ante nombres largos, la consulta de pagos sin identificadores técnicos, la copia y edición del recordatorio, y la distinción entre emisiones de reservas y ventas. El perfil y el diálogo se revisaron a 360, 390, 768, 1024, 1440 y 1920 px en ambos temas. La compilación de TypeScript y Vite, y ESLint sobre el repositorio de trabajo, pasaron.
