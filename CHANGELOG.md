# Historial de cambios conocidos

Orden de más reciente a más antiguo. Los hashes identifican commits del repositorio. Los títulos de versión proceden de Git; `package.json` declara `1.0.0`. El historial de Git por sí solo no acredita qué versión atiende producción.

| Referencia | Cambios identificados |
|---|---|
| 9 de diciembre de 2026 · Etapa 1 de sorteos local | Tómbola persistente durante la transición al ganador, repintado adaptativo y laboratorio administrativo con datos ficticios. El confeti del laboratorio brota de la pelota ganadora, que conserva un halo cálido. [Diagnóstico y verificación](docs/SORTEO_ETAPA_1.md). |
| 8 de diciembre de 2026 · Rentabilidad local | Mis ganancias y Gastos e inversión sustituyen las vistas de simulación. Recuperación de inversión con costos completos, resultado provisional tras el sorteo si queda una regularización y edición directa de costos de premios. Se conserva Excel. |
| 6 de diciembre de 2026 · Mejora 05.3 local | Reportes abre una rifa, simplifica el Resumen, separa teléfonos, precisa la cronología y distingue la cobranza vigente de las devoluciones. Incluye el [informe y la conciliación de solo lectura](docs/REPORTES_05_3.md). |
| 4 de diciembre de 2026 · Mejora 05.2 local | Reportes con encabezado compacto, cuatro indicadores en Resumen, gráficos ligeros, tablas adaptadas a móvil y detalle cronológico de participante. Rentabilidad se organiza en cuatro vistas internas. Los historiales usan la fecha del evento antes de paginar. |
| 3 de diciembre de 2026 · Etapa UI/UX 07 local | Rediseño de las seis pestañas de Reportes. Incluye cortes rápidos de Lima, indicadores y gráficos por sección, filtros y paginación, paneles con retorno al contexto, escenarios comerciales y Excel por pestaña con auditoría opcional. Usa las RPC y las vistas existentes. |
| 3 de diciembre de 2026 · Etapa UI/UX 06.11 local | Directorio alineado, perfil y operaciones compactas, presentación por número de las emisiones y recordatorio editable con vista previa de WhatsApp. Los saldos pendientes y los comprobantes de reserva se distinguen visualmente. |
| 3 de diciembre de 2026 · Etapa UI/UX 06 local | Directorio y perfil por participante, clasificación por frecuencia, premios adjudicados, contacto por WhatsApp, detección de coincidencias, centro de cobros e historial privado de recordatorios manuales. Migración 27. |
| 3 de diciembre de 2026 · Paleta UI/UX 05.1 local | Números de la rifa usa la paleta suave por estado en cuadrícula y leyenda, con indicadores de superficie uniforme, iconos y resaltado breve al pasar el cursor. |
| 3 de diciembre de 2026 · Corrección UI/UX 05.1 local | El historial muestra cinco filtros por tipo de operación con contadores de toda la rifa. Las tarjetas presentan su estado financiero individual. |
| 3 de diciembre de 2026 · Ajuste UI/UX 05.1 local | Las reservas confirmadas muestran el aviso flotante en ámbar. Ventas, reservas y abonos comparten el mecanismo de confirmación visual. |
| 3 de diciembre de 2026 · Etapa UI/UX 05.1 local | Acordeón de operaciones, estados financieros por color, resumen y abonos compactos, historial y detalles a demanda, filtros de pago y accesos a boleto y WhatsApp. |
| 3 de diciembre de 2026 · Paleta del inventario UI/UX 05 local | Gris para disponibles, azul pizarra para vendidos, ámbar para reservados y verde para seleccionados en los indicadores, la leyenda y la cuadrícula. |
| 3 de diciembre de 2026 · Ajuste UI/UX 05 local | Confirmación flotante al registrar ventas. Los boletos reservados comparten el ámbar del inventario en estado, icono y números. |
| 3 de diciembre de 2026 · Rediseño UI/UX 05 local | Números y ventas con inventario adaptable, búsqueda, filtros, resumen de asignación, desglose de ofertas, progreso de abonos y detalles expandibles de operaciones. |
| 3 de diciembre de 2026 · Etapa UI/UX 05 local | Historial de operaciones paginado en sus cinco categorías con búsqueda global por nombre, número o teléfono, tamaño persistente y contadores completos. |
| 3 de diciembre de 2026 · validación de encabezados de Netlify | El build de Netlify omite el archivo de reglas de Cloudflare Pages y aplica las cabeceras definidas en `netlify.toml`. |
| 3 de diciembre de 2026 · compatibilidad con Cloudflare Pages | CORS común para las dos consultas públicas con orígenes explícitos. Los enlaces compartidos, QR y mensajes usan una base pública estable. Cloudflare Pages recibe las cabeceras de seguridad de la SPA. |
| 3 de diciembre de 2026 · Mejora UI/UX 04 local | Premios con tarjetas y lista compacta, búsqueda, filtros, indicadores, panel lateral de alta y edición, confirmación de eliminación y vista previa de un movimiento por guardado. |
| 3 de diciembre de 2026 · confirmación de copia en la ficha | El botón indica que está copiando y muestra «Copiado» cuando el navegador confirma la escritura. Si la solicitud queda pendiente durante dos segundos o falla, se abre el enlace seleccionado para copiarlo manualmente. |
| 3 de diciembre de 2026 · corrección UI/UX 03.2 | Página pública y Copiar enlace apuntan a la disponibilidad habilitada. La confirmación de copia conserva la altura de la cabecera y el enlace se puede seleccionar si el navegador bloquea el portapapeles. |
| 3 de diciembre de 2026 · Mejora UI/UX 03.2 local | Cabecera de rifa plegable con imagen, estado, datos del sorteo, acciones rápidas e inventario segmentado. Barra de módulos con iconos y desplazamiento móvil. Retorno al Resumen o a la biblioteca con sus filtros, orden y página. |
| 3 de diciembre de 2026 · Mejora UI/UX 03.1 local | Biblioteca Mis rifas con indicadores globales, búsqueda, filtros por estado y fecha del sorteo, ordenamiento, tarjetas y lista paginadas y preferencia persistente. Muestra imágenes de la rifa, progreso de ventas y accesos a la ficha, al sorteo, a los resultados y a la disponibilidad pública según corresponda. |
| 3 de diciembre de 2026 · acceso público en el Resumen | Página pública abre el enlace de disponibilidad habilitado. El botón queda deshabilitado cuando la rifa carece de ese enlace. |
| 3 de diciembre de 2026 · consulta pública en desarrollo | Vite reenvía también la consulta pública de rifas y boletos desde el origen local. Se comprobó la apertura de la rifa reportada en Edge desde `127.0.0.1:5173`. |
| 3 de diciembre de 2026 · Mejora UI/UX 02 local | Rediseño del Resumen general con rifa destacada, indicadores, grupos por estado y accesos rápidos a la gestión, ventas y página pública. Reutiliza los datos y la navegación existentes. |
| 3 de diciembre de 2026 · Mejora UI/UX 01 local | Estructura global del panel con menú lateral plegable, navegación móvil, encabezado fijo, selector de tema y menú de cuenta. Paleta verde y dorada, Inter local y estados visuales específicos para las acciones destructivas. |
| 30 de noviembre de 2026 · Mejora 05 local | Reportes con cortes en Perú y seis hojas XLSX seleccionables. Costos privados de premios, gastos con historial, acuerdos de devolución explícitos y desembolsos parciales. Migraciones 24 y 25. |
| 30 de noviembre de 2026 · Mejora 05.1 local | Rendimiento por modalidad, cotizaciones históricas, detalle por número y proyección con punto de equilibrio en Reportes. Se amplían tres hojas XLSX. Migración 26. |
| 29 de noviembre de 2026 · ajuste visual de la Mejora 07 | Acciones agrupadas por enlace y mensaje en difusión, con regeneración aparte. Selección de Yape, Plin y Otros en tarjetas horizontales. |
| 29 de noviembre de 2026 · ajuste de la Mejora 07 | Un botón en Reglas del sorteo, confirmación modal de guardado y tarjetas de selección de pago más compactas. |
| 29 de noviembre de 2026 · Mejora 07 local | Configuración por categorías con navegación adaptable, conservación de borradores y guardados originales. |
| 29 de noviembre de 2026 · disponibilidad en modo oscuro | El botón para copiar el número de pago usa los colores de la tarjeta, con texto legible en ambos temas. |
| 29 de noviembre de 2026 · disponibilidad en desarrollo | Vite reenvía la consulta pública de disponibilidad desde el origen local para que la vista previa funcione con el dominio de producción configurado en Supabase. |
| 29 de noviembre de 2026 · Mejora 06 y migración 23 local | Disponibilidad pública con tarjetas de precio y ofertas aplicables, descuento en vivo, contador de premios pendientes e invitación según la admisión de nuevas ventas. |
| 29 de noviembre de 2026 · Mejora 04 local | Selector de envío con tarjetas de ventas pagadas y reservas que ya tienen un boleto vigente, con búsqueda por participante, teléfono o número, conteo, orden por emisión y actualización automática. |
| 29 de noviembre de 2026 · migración 22 local | Participación de nuevas ventas en vivo por rifa, bloqueo persistente por premio, confirmación de elegibilidad en la venta y consulta de candidatos iniciales en el historial de extracciones. |
| 25 de noviembre de 2026 · migración 20 local | Métodos de pago por rifa con logos locales, franja descargable, saldo del boleto y copia de la referencia en las consultas públicas. |
| 25 de noviembre de 2026 · interfaz local | El catálogo de disponibilidad y del boleto muestra un premio por fila en móvil, con la foto más grande junto al texto. En escritorio distribuye los premios en columnas según el espacio disponible. |
| 25 de noviembre de 2026 · migración 19 local | Tema claro u oscuro por visitante y colores por estado de número. El ícono de RifaPes en la consulta pública y el botón de pantalla completa del sorteo conservan contraste en ambos temas. Los enlaces de disponibilidad y boletos abren WhatsApp Web en PC y permiten copiar el mensaje completo. |
| 25 de noviembre de 2026 · migración 18 local | Disponibilidad pública opcional por rifa, filtros, ocupación, actualización en pestañas visibles y catálogo completo compartido con el boleto. |
| 25 de noviembre de 2026 · migración 17 local | Opción de participación con saldo por rifa, reservas vigentes y titular fijado en cada extracción. La configuración, la vista previa y WhatsApp reflejan la regla. Guía de mantenimiento en PDF. |
| Correcciones locales de la migración 16 | Cotización de reservas en el historial, mensajes por estado de pago, boletos parcialmente anulados y seguimiento de extracciones entre pantallas. |
| Trabajo local sobre `4b99054`, migración 16 | Historial de operaciones por estado, reservas indefinidas, trazabilidad de anulaciones y modalidad «Sin definir». Catálogo público completo, esfera sin el límite visual de 12 y ventas opcionales durante el evento con candidatos registrados por extracción. |
| `4b99054`, migración 15 | Envío de boletos, plantillas de WhatsApp por modalidad, contraste del boleto y ubicación presencial de Google Maps. |
| `28ff926`, migraciones 13–14 | Boletos agrupados, promociones, ajustes parciales, anulación de rifa con devoluciones y Google Meet. |
| `3cfae7a`, migraciones 11–12 | Segunda administradora aislada, emisión desde reservas o ventas, prioridades de premios y sorteos por puestos. |
| `56e9dc9`, migraciones 1–10 | Base de rifas, participantes, reservas, ventas, abonos, resumen financiero, sorteos, boletos públicos, imágenes y edición de plantillas. |

## Evidencia de verificación

Para Cloudflare Pages pasaron 50 pruebas de Node con PostgreSQL temporal, incluidas siete de CORS, y 29 recorridos de Edge con Supabase simulado. El recorrido de difusión se repitió desde un origen local con la base pública de Cloudflare y comprobó el portapapeles, WhatsApp y los QR del ZIP. También pasaron ESLint y la compilación con las variables públicas de prueba. La publicación y la comprobación en los dominios alojados están pendientes.

Para el ajuste de confirmación pasaron 9 recorridos en Edge local con Supabase simulado, ESLint y la compilación. El recorrido de la ficha comprobó el portapapeles real, una solicitud rechazada y una sin respuesta, con confirmación visible y sin desplazamiento en móvil. Queda pendiente comprobarlo en Opera GX.

Para la corrección del enlace de la etapa 03.2 pasaron 9 recorridos en Edge con Supabase simulado que cubren la ficha, la biblioteca, el Resumen y la disponibilidad pública. A 320 px se comprobó que copiar el enlace o cerrar el diálogo de copia manual conserva la altura de la cabecera y la posición de desplazamiento. También pasaron ESLint y la compilación.

Para la Mejora UI/UX 03.2 pasaron 42 pruebas de Node con PostgreSQL 17 temporal y 24 recorridos en Edge con Supabase simulado. Se comprobaron los cuatro estados de la rifa, el acceso durante las ventas en vivo, los datos incompletos, la fecha vencida, la imagen transparente y su alternativa, un nombre largo, el avance sobre 100 000 números, la apertura y copia de la página pública y el retorno al origen. La ficha se probó en ambos temas a 320, 768 y 1440 px, con navegación por teclado y conservación de una selección de números y un borrador al plegar. También pasaron ESLint y la compilación.

Para la Mejora UI/UX 03.1 pasaron 42 pruebas de Node con PostgreSQL 17 temporal y 23 recorridos de Edge con Supabase simulado, incluidos los tres recorridos nuevos de la biblioteca. Se verificaron la creación, los accesos por estado, el cambio de mes en Lima, la paginación, los filtros combinados, la imagen transparente, los estados vacíos y de error, y ambos temas entre 320 y 1600 px. También pasaron ESLint y la compilación.

Para la Mejora UI/UX 02 pasaron 42 pruebas de Node con PostgreSQL 17 temporal y 20 recorridos de Edge con Supabase simulado. Se comprobaron las cuentas con y sin rifas activas, el filtro y los totales, las acciones de gestión, venta y página pública, los anchos de 320 a 1280 px en ambos temas y la carga del Resumen con las consultas originales. También pasaron ESLint y la compilación.

Para la Mejora UI/UX 01 pasaron 42 pruebas de Node con PostgreSQL 17 temporal y 17 recorridos de Edge con Supabase simulado. Se comprobaron el menú expandido y contraído, los cambios de foco, la ruta activa, ambos temas, el ancho de 320 a 1280 px, el cierre de sesión y las descargas de boletos. También pasaron ESLint y la compilación.

Para la Mejora 05 pasaron 40 pruebas de Node con PostgreSQL 17 temporal y dos conexiones, y 14 recorridos de Edge con Supabase simulado. Se comprobaron permisos, fechas de corte, costos después del sorteo, historia de gastos, devolución concurrente y una rifa con 1006 pagos. Microsoft Excel 16 abrió las seis hojas de la descarga de prueba y conservó los importes numéricos, los ceros iniciales y los textos que comienzan por `=`. También pasaron ESLint y la compilación. La integración con el proyecto de pruebas queda pendiente.

Para la Mejora 07 pasaron 36 pruebas con PostgreSQL temporal y 12 recorridos de Edge con Supabase simulado. Se probaron los borradores, la validación entre categorías, los guardados, la difusión, los estados de la rifa y la distribución de los cinco paneles entre 320 y 1280 px. También pasaron ESLint y la compilación.

Para la migración 22 pasaron 35 pruebas con PostgreSQL 17.12 temporal y dos conexiones, y 10 recorridos de Edge con Supabase simulado. Se comprobaron ambas modalidades, ventas simultáneas con la primera extracción, bloqueo entre rondas, reapertura, cobros del último premio, actualización con historial y regresiones de reservas. También pasaron ESLint y la compilación. La integración en el proyecto Supabase de pruebas queda pendiente.

Para la migración 20 pasaron 25 pruebas de Node sobre PostgreSQL temporal, seis recorridos en Edge, ESLint y la compilación. Se comprobaron el QR y los píxeles del logo y de la referencia en el PNG descargado. En la demostración local se cambió de Yape a una referencia personalizada y se restauró Yape, conservando el enlace del boleto y su saldo de S/ 30 sobre S/ 40.

Para la migración 18 pasaron 24 pruebas de Node sobre PostgreSQL temporal (incluida la contenedora) y seis recorridos en Edge con Supabase simulado. Se probaron catálogos de 25 y 50 premios, aislamiento, revocación, inventario, pérdida de conexión y persistencia de filtros durante el refresco. ESLint y la compilación finalizaron correctamente. La integración en el dominio de destino queda pendiente.

El 25 de noviembre pasaron 23 pruebas de Node sobre PostgreSQL temporal (incluida la contenedora), cinco recorridos en Edge con Supabase simulado, ESLint y la compilación. Se comprobó el switch en ambas posiciones, la exclusión de bajas y vencimientos, la conservación del ganador tras vencer su reserva, la regla por persona y la incorporación de ventas en vivo sin duplicar números.

En la conversación de desarrollo del 24 de noviembre de 2026, la última ejecución SQL registrada informó **20 pruebas aprobadas** en el conteo de Node, incluida la prueba contenedora. La última ejecución de Playwright informó **5 recorridos aprobados en Edge**. También finalizaron correctamente la compilación y ESLint. Los escenarios cubiertos por módulo están en [FUNCIONALIDADES.md](FUNCIONALIDADES.md). Esos resultados corresponden a la revisión anterior.

En la verificación posterior de estas correcciones, Node informó 21 pruebas aprobadas, incluida la actualización desde la versión 15 con datos históricos. Los cinco recorridos de Edge pasaron tras corregir la expectativa de un boleto de tres números y repetir el recorrido afectado. Dos pestañas observaron el mismo ganador sin recargar manualmente. ESLint, TypeScript y la compilación de producción finalizaron correctamente en una copia temporal.

## Documentación modular

Se incorporaron [instrucciones permanentes](AGENTS.md), [arquitectura](ARQUITECTURA.md), [funcionalidades y aceptación](FUNCIONALIDADES.md), este historial y [pendientes](PENDIENTES.md) para continuar el proyecto en conversaciones independientes.
