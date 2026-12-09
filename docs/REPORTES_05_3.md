# RifaPes · Reportes 05.3

## Parte A · Cambios en la interfaz

La entrega se integró en el directorio principal de RifaPes, en la rama `feature/redisenio-reportes-experiencia-publica`. Los cambios locales se pueden revisar en el panel de control de código fuente del IDE.

Al entrar, Reportes consulta la primera rifa activa por fecha de creación ascendente. El selector conserva ese orden. Si no hay activas, prioriza la rifa abierta más reciente y después la cerrada de creación más reciente. Las cerradas incluyen finalizadas y anuladas. Un empate de creación se resuelve de forma estable por identificador. El consolidado está disponible como elección manual. Una cuenta sin rifas recibe un estado vacío.

| Elemento | Qué representa |
| --- | --- |
| Total vendido | Importe acordado de las ventas vigentes hasta la fecha final elegida. Una reserva convertida aporta la venta resultante una sola vez. |
| Dinero recaudado | Pagos y abonos confirmados hasta la fecha final, menos devoluciones efectivamente desembolsadas. Puede incluir dinero recibido por operaciones dadas de baja. |
| Pendiente por cobrar | Saldo conocido de ventas y reservas vigentes. El desglose muestra ambas deudas por separado. |
| Ganancia actual | Dinero recaudado menos los costos de premios y gastos registrados. Se indica cuándo el resultado es provisional. |
| Ventas por modalidad | Los números y los importes proceden de los tramos de la cotización histórica. Ofertas muestra la cantidad de paquetes. Solo aparece la fila histórica adicional si existen ventas sin modalidad identificable. |
| Avance de cobranza | Compromiso vigente menos saldo vigente, dividido entre ese mismo compromiso. El saldo por devolver se lleva por separado. |
| Estado de los números | Vendidos, reservados y disponibles de la misma instantánea. |

En una compra mixta de cuatro números por S/ 35, con un paquete de S/ 25 y un número individual de S/ 10, se conocen ambos importes vendidos. Si hay un abono de S/ 20 sin imputación por modalidad, las celdas de cobro y saldo de las modalidades afectadas muestran un guion. El total recoge S/ 20 cobrados y S/ 15 pendientes. El Excel conserva sus hojas, filtros, opciones de auditoría y el análisis complementario.

Participantes e Historial separan nombre y teléfono. El detalle permite cerrar con el botón, Escape o el fondo, conserva el foco y el contexto del listado, y ordena numéricamente los números vigentes e históricos. El ranking se abre a demanda e identifica su columna de pago neto histórico. Ventas y reservas distingue operaciones y números, y mantiene los dos gráficos visibles. La tabla de bajas conserva todos sus campos en el detalle. Al seleccionar una sola rifa, el nombre figura en el encabezado.

El historial se ordena antes de paginar por el instante de la venta, la reserva, su conversión o la baja, según el evento. Se presentan los segundos disponibles en Lima. El orden conserva microsegundos de PostgreSQL. Si coinciden conversión y venta, el vínculo de origen permite situar la venta encima de la conversión. Para flujos independientes simultáneos, el identificador solo estabiliza la presentación. Las fechas desconocidas quedan al final. Una operación cerrada sin emisión vinculada se identifica como tal.

Los indicadores de devolución muestran el desembolso del período y el saldo acordado hasta la fecha final. Para el porcentaje se toman las mismas operaciones, se cuenta cada venta una vez y se usa el desembolso **acumulado** hasta esa fecha dividido entre desembolso acumulado más saldo pendiente. Las revisiones del mismo acuerdo no se suman entre sí.

### Archivos y reutilización

| Área | Archivos de la mejora |
| --- | --- |
| Integración, selector y Resumen | `src/main.tsx`, `src/reportes.tsx`, `src/resumen-reportes.tsx`, `src/comercial.ts` |
| Historial y detalle | `src/reportes-participantes.tsx`, `src/tablas-comerciales.ts`, `src/cronologia-reportes.ts`, `src/finanzas.ts` |
| Bajas, controles y presentación | `src/reportes-bajas.tsx`, `src/controles-reportes.tsx`, `src/controles-financieros.tsx`, `src/ayuda.tsx`, `src/estilo.css` |
| Pruebas y diagnóstico | `pruebas/reportes.mjs`, `pruebas/interfaz/reportes.spec.ts`, `docs/diagnostico-reportes-05-3.sql` |
| Documentación | `README.md`, `FUNCIONALIDADES.md`, `ARQUITECTURA.md`, `CHANGELOG.md`, `PENDIENTES.md` y este informe |

Se reutilizaron la RPC `fuentes_reportes`, los cálculos en céntimos de `calcularReporte` y `calcularComercial`, las cotizaciones por versión, los indicadores, la distribución de números, las tablas paginadas, la ayuda accesible y el diálogo nativo. La mejora usa la estructura existente de Supabase.

### Comparación con 05.2

Con la misma fuente ficticia se ejecutaron ambos motores sobre la base 05.2 y sobre 05.3. Coincidieron los cinco importes y las tres columnas del ranking en los tres cortes. Valores en soles.

| Corte de Lima | Vendido | Neto recibido | Por cobrar | Ganancia | Por devolver |
| --- | ---: | ---: | ---: | ---: | ---: |
| 30/11/2026, venta vigente con abono | 50.00 | 20.00 | 30.00 | 8.00 | 0.00 |
| 03/12/2026, después de la baja y del acuerdo | 0.00 | 50.00 | 0.00 | 38.00 | 30.00 |
| 05/12/2026, después de devolver S/ 10 | 0.00 | 40.00 | 0.00 | 28.00 | 20.00 |

### Verificación local

- `npm test` pasó 52 pruebas con PostgreSQL temporal, incluida la conciliación de solo lectura.
- TypeScript y Vite compilaron la aplicación. ESLint pasó al excluir los directorios de trabajo auxiliares bajo `output`.
- La primera pasada completa de Edge, con Supabase simulado, aprobó 73 de 74 recorridos. El caso de incorporación desde el siguiente premio agotó el tiempo de espera. Al repetir desde la rama actual pasaron los dos recorridos de incorporación y los seis de Reportes, incluida la prueba agregada de conversión y conciliación de compras mixtas. La revisión abarcó ambos temas, de 320 a 1920 px, y la descarga e inspección de las hojas XLSX.

## Parte B · Investigación financiera y funcional

### Conciliación del ranking comercial

La conciliación con los registros de producción está pendiente de lectura autenticada. Para cada caso, verifica los identificadores, números, cotizaciones, operaciones, fechas, pagos, devoluciones y acuerdos de la rifa seleccionada.

La consulta obtiene ventas, reservas, pagos, acuerdos y desembolsos en conjuntos separados. `calcularReporte` reúne los movimientos por identificador de venta y agrupa las operaciones por la pareja rifa–persona. Una reserva convertida aporta cero pagos propios. `participantesFiltrados` y `consolidar` preparan esos datos para el ranking. Un mismo importe puede tener alcances distintos según la columna. [Fuente SQL](../supabase/migrations/20261130000200_fuentes_reportes.sql) · [Cálculo financiero](../src/finanzas.ts) · [Ranking](../src/reportes-participantes.tsx)

| Magnitud | Regla que usa la aplicación |
| --- | --- |
| Números adquiridos | Números distintos de ventas vigentes de la rifa |
| Comprometido vigente | Importe de las ventas y reservas vigentes |
| Pagado en operaciones vigentes | Neto de pagos y devoluciones de esas operaciones |
| Neto histórico recibido | Todos los pagos confirmados menos todas las devoluciones realizadas de la persona en la rifa |
| Pendiente de devolver | Devoluciones heredadas pendientes más saldo del último acuerdo después de los desembolsos |

Para verificar el neto histórico, suma los pagos identificados y resta las devoluciones efectivas. Para identificar dinero recibido en bajas, resta el pago neto de las operaciones vigentes. La diferencia entre neto histórico y compromiso vigente no determina una deuda de devolución.

| Hipótesis | Evidencia necesaria |
| --- | --- |
| Dos pagos o un duplicado | Dos identificadores, sus ventas, horas, medios y referencias. La duplicidad del pago real requiere contrastar el comprobante. |
| Dinero retenido, devolución pendiente o venta anulada | Estado previo y baja, importe cobrado, último acuerdo, devolución heredada y desembolsos efectivos de esa venta. |
| Cobro contado al convertir una reserva | Vínculo `id_reserva_origen` y movimientos de la venta derivada, contados por identificador una sola vez. |
| Acumulación histórica o ajuste parcial | Números originales y vigentes, cotización anterior, números retirados y dinero neto de cada operación. |
| Unión multiplicativa, agrupación incorrecta o mezcla de rifas | Comparar el resultado independiente por venta, persona y rifa con el ranking del mismo alcance. Examinar por separado los identificadores que compartan nombre. |

El código explica por qué es posible que el neto histórico supere al compromiso vigente. La causa concreta, la corrección del resultado real y cualquier actuación financiera quedan pendientes de evidencia. La prueba local reproduce el mecanismo con otros importes: S/ 30 de una venta vigente y S/ 30 de una baja dan S/ 60 históricos, con S/ 10 pendientes de devolución. Corresponde a datos ficticios.

Las [consultas de solo lectura](diagnostico-reportes-05-3.sql) usan la identidad autenticada de la propietaria y el alcance **Todo el historial**. La primera concilia ambos participantes y localiza otras diferencias positivas en la misma rifa. La segunda lista los eventos, fechas de Lima, estados de origen, números, versiones de precio, ofertas, pagos, ajustes, acuerdos, desembolsos y boletos. Una consola sin identidad de propietaria devolverá un conjunto vacío. Para contrastar un corte histórico distinto, hace falta la instantánea y los filtros de ese corte.

### Cronología de conversiones y boletos

La secuencia real y los estados de sus boletos requieren la segunda consulta. La prueba local cubre la conversión vinculada, el empate entre conversión y venta y su posición a ambos lados de un límite de página. La fecha de emisión de un boleto transferido puede preceder a la venta. Al convertir, la base vuelve a vincular ese boleto a la venta derivada. El detalle refleja el vínculo que conserva la fuente. [Conversión y boletos](../supabase/migrations/20261126000100_reservas_despues_sorteo.sql)

### Cancelada, anulada y vencida

- **Cancelada** se usa para una reserva liberada y para una venta dada de baja cuyo estado previo era pendiente. En ventas antiguas sin estado previo, el reporte también utiliza esa etiqueta y la fuente señala la falta de evidencia.
- **Anulada** identifica una venta dada de baja que figuraba como pagada. La base guarda la baja de venta con el estado técnico `cancelada` y registra el estado anterior. Una anulación parcial retira únicamente los números seleccionados, ajusta el total pactado y conserva los restantes.
- **Vencida** corresponde al vencimiento de la reserva según su fecha, su estado y la regla de conservación después del sorteo.

La liberación manual de reservas admite rifas activas, en sorteo o terminadas con reservas conservadas. La baja manual de una venta se admite en una rifa activa y, tras finalizar, para la venta pendiente de una reserva conservada. Las bajas liberan los números afectados, invalidan sus boletos y conservan pagos y abonos. Cuando hay dinero recibido, la decisión de devolución puede ser completa, parcial o sin devolución. El neto histórico disminuye al registrarse un desembolso efectivo. [Reglas de reservas](../supabase/migrations/20261126000100_reservas_despues_sorteo.sql) · [Baja y acuerdos](../supabase/migrations/20261130000100_gestion_financiera.sql) · [Ajustes parciales](../supabase/migrations/20261124000400_operaciones_en_vivo.sql)
