# Rediseño UI/UX de RifaPes 3.0

El rediseño conserva los flujos de negocio y se desarrolla de forma acumulativa en `feature/redisenio-ui-ux`. La rama se creó a partir de `e408b01` y avanzó hasta `e0fd515`, la referencia local de `origin/main` que ya incluía las etapas anteriores y las correcciones posteriores de enlaces públicos.

| Etapa | Alcance | Estado en la rama |
| --- | --- | --- |
| 01 | Estructura global, navegación, encabezado y menú lateral | Incorporada en `d6c747c` |
| 02 | Resumen general | Incorporada en `7424c6c` |
| 03.1 | Biblioteca y listado de rifas | Incorporada en `7424c6c` |
| 03.2 | Administración individual de la rifa | Incorporada en `7424c6c` |
| 04 | Premios | Incorporada en `e408b01` |
| 05 | Números, ventas e historial de operaciones | Paginación incorporada dentro de esta etapa. La aprobación de la etapa sigue pendiente. |
| 06–11 | Participantes, reportes, logo Boleto ganador, páginas públicas, sorteo en vivo y validación integral | Pendientes. La etapa 06 requiere aprobación del usuario. |

## Etapa 05 · Paginación del historial de operaciones

- **Todas**, **Ventas**, **Reservas**, **Cancelados** y **Anulados** muestran el total de operaciones de la rifa para su categoría. El pie indica el intervalo visible y el total que coincide con la categoría y la búsqueda.
- La vista muestra 10 operaciones por defecto. El selector permite 10, 20 o 50 y guarda la elección en el navegador mediante `localStorage`.
- La búsqueda cubre todo el historial por nombre, teléfono disponible o número asociado. Admite nombres sin tildes, números con ceros a la izquierda y teléfonos con separadores. Cambiar la categoría, la búsqueda o el tamaño lleva a la primera página.
- El historial se ordena por fecha de registro o cambio de estado, de la más reciente a la más antigua. Los empates se resuelven por tipo de registro e identificador de venta, reserva o ajuste.
- Los botones de primera página, anterior, página numerada, siguiente y última tienen nombres accesibles. La página actual se identifica en verde y con `aria-current`. Los puntos suspensivos indican saltos. Los controles de navegación aparecen cuando hay más de una página.
- Ventas, reservas, cancelaciones, anulaciones y ajustes reutilizan la recarga existente. La vista mantiene la categoría, el término y la página si esta sigue disponible. Si desaparece, muestra la última página disponible.

### Carga de datos

[`src/datos.ts`](../src/datos.ts) obtiene los datos de Supabase en lotes ordenados de 500 hasta agotar cada fuente. [`src/operaciones.tsx`](../src/operaciones.tsx) combina ventas, reservas y ajustes con sus datos relacionados. La paginación recorta las filas que se renderizan después de ordenar y filtrar. La carga completa sigue disponible para la cuadrícula, los abonos y las acciones de boletos. Los indicadores y reportes mantienen sus propias fuentes.

La descarga inicial crece con los datos consultados. Para rifas de mayor volumen se podrá medir esa carga y evaluar una consulta específica de historial que devuelva filas, total filtrado y contadores por categoría con orden estable y autorización por propietaria. Para reducir tráfico, esa consulta tendría que acompañarse de cargas separadas para las acciones y los datos auxiliares que la pantalla sigue utilizando.

### Validación y entorno

El recorrido [`historial-operaciones.spec.ts`](../pruebas/interfaz/historial-operaciones.spec.ts) usa datos ficticios y solicitudes de Supabase interceptadas. Cubre 0, 1, 10, 11, 68, 500 y 1 001 operaciones, además de búsqueda, categorías, preferencias, teclado, fechas empatadas y cambios posteriores al registro y la baja de operaciones. Los controles usan los colores y el foco del sistema visual en [`src/estilo.css`](../src/estilo.css).

Pasaron 37 pruebas de interfaz en Edge con Supabase simulado y 50 pruebas de `npm test`, que incluyen PostgreSQL temporal con dos conexiones y pruebas de CORS. También pasaron `npm run build` y ESLint al excluir los worktrees locales de `output/`.

La configuración alojada de Branch Deploys de Netlify y la asignación a un Supabase de pruebas independiente quedan por verificar antes de una validación remota.
