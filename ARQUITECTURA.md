# Arquitectura de RifaPes

Aplicación de una sola página con React 19, TypeScript y Vite. Supabase aporta Auth, PostgreSQL, Storage y dos Edge Functions en Deno. Cloudflare Pages compila con Node 24, publica `dist` y sirve las rutas directas de la SPA con `index.html`. El despliegue anterior de Netlify da acceso a enlaces ya emitidos. Las versiones exactas están en `package-lock.json`.

## Mapa para conversaciones por módulo

| Módulo | Entrada principal | Conexiones |
|---|---|---|
| Acceso y navegación | `src/main.tsx`, `src/panel.tsx`, `src/panel.css` | Sesión de Supabase, perfil, módulos y estilos compartidos de administración. |
| Resumen general | `src/resumen.tsx`, `src/resumen.css` | Reutiliza las rifas y las vistas de indicadores y estados que carga `src/main.tsx`. Gestionar abre la ficha de rifa y Vender inicia en su pestaña Números y ventas. |
| Biblioteca de rifas | `src/biblioteca-rifas.tsx`, `src/biblioteca-rifas.css` | Usa el catálogo y los indicadores de `vw_resumen_rifa` que ya carga el panel tras verificar el perfil. Filtra, ordena y pagina en el navegador. Conserva la preferencia de vista en `localStorage` y abre el mismo `PanelRifa`, con acceso directo a Sorteo cuando corresponde. |
| Administración individual | `src/gestion.tsx`, `src/administracion-rifa.tsx`, `src/administracion-rifa.css` | `PanelRifa` pasa a la cabecera la fila de `vw_resumen_rifa` de la rifa abierta y la cantidad de premios de su lectura existente. La expansión pertenece a la cabecera. La pestaña y su contenido se administran en `PanelRifa`. `src/main.tsx` mantiene montada la biblioteca mientras muestra la ficha y registra si se abrió desde el Resumen. |
| Rifas y premios | `src/gestion.tsx` | Configuración por rifa y fotos en Storage. |
| Centro de participantes | `src/participantes.tsx`, `src/datos-participantes.ts`, `src/formulario-persona.tsx`, `src/cobros-participantes.tsx` | Directorio global, perfiles a demanda, comprobación de coincidencias compartida con ventas y reservas, cobros e historial privado. El perfil enlaza al acordeón de la operación y al flujo existente de Boletos. |
| Premios de la rifa | `src/premios.tsx`, `src/editor-premio.tsx`, `src/premios.css` | `PanelRifa` comparte su lectura de premios y costos con la pestaña administrativa. El editor también atiende Reportes. El organizador previsualiza el desplazamiento de un premio y guarda con `guardar_premio`, que bloquea la rifa y desplaza el tramo afectado en una sola transacción. |
| Operaciones y finanzas | `src/operaciones.tsx`, `src/inventario-operaciones.tsx`, `src/panel-operacion.tsx`, `src/ofertas.tsx`, `src/pagos.tsx` | Inventario y selección local, reservas, cotización, venta, abonos, anulaciones y devoluciones. El historial consulta `fuentes_comerciales_reportes` a demanda. El formulario conserva el UUID de solicitud al reintentar y usa la sobrecarga existente de `confirmar_pago` con `p_solicitud`. |
| Reportes administrativos | `src/reportes.tsx`, `src/controles-reportes.tsx`, `src/reportes-{participantes,pagos,ganadores,rentabilidad}.tsx`, `src/finanzas.ts`, `src/comercial.ts`, `src/tablas-reportes.ts`, `src/excel-reportes.ts` | Alcance por rifa y estado, cortes de Perú, cálculos en céntimos, las seis pestañas y exportación XLSX. |
| Boletos y transmisión | `src/boletos.tsx`, `src/plataformas.tsx` | Plantilla, consulta pública, descargas, catálogo y envío del organizador. |
| Disponibilidad pública | `src/disponibilidad.tsx`, `src/catalogo-premios.tsx` | Configuración por propietaria, inventario de `numero_rifa` y catálogo compartido con boletos. |
| Sorteo en vivo y laboratorio | `src/sorteo.tsx`, `src/tombola.tsx`, `src/motor-tombola.ts`, `src/laboratorio-sorteo.tsx` | PostgreSQL determina candidatos y resultados oficiales. Canvas 2D conserva las posiciones por número y recibe la selección como dato. El laboratorio usa el mismo motor a través del controlador visual, con datos ficticios en memoria y el acceso administrativo existente. |
| Compartido | `src/datos.ts`, `src/controles.tsx`, `src/ayuda.tsx`, `src/estilo.css` | Cliente Supabase, lecturas paginadas, RPC, formatos y componentes reutilizables. |

El panel aplica su paleta y tipografía bajo `.app`. Los estilos base siguen sirviendo a las consultas públicas y a las plantillas de boletos. La sesión sigue usando Supabase Auth y el tema se guarda en la preferencia local existente `tema`.

## Datos y límites de acceso

- **Administración.** Auth identifica la cuenta; `perfil` delimita la propiedad de `rifa` y `persona`. La interfaz lee tablas o vistas con RLS y solicita operaciones mediante RPC. Las funciones que modifican una rifa comprueban propiedad y estado y coordinan las operaciones concurrentes.
- **Comercio.** `numero_rifa` representa el inventario. `reserva` y `venta` tienen detalles por número. `oferta_rifa`, `pago`, `devolucion` y `ajuste_venta` permiten reconstruir precios y movimientos. `vw_historial_reservas` reutiliza `cotizar_reserva` para el saldo. `vw_comprobantes_operacion` aporta el estado de pago o reserva de cada número al envío privado. Las vistas alimentan el resumen, el historial y las cuentas por cobrar.
- **Disponibilidad.** La migración 18 añade un UUID único y las preferencias en `rifa`. La función Edge `consultar-disponibilidad` comprueba frecuencia y formato, responde con `no-store` y usa la RPC de lectura exclusiva de `service_role`. La migración 19 conserva el arreglo de números y añade los arreglos de números públicos `reservados` y `comprados_emitidos`. Un boleto vigente emitido desde la reserva pasa al segundo grupo. Las versiones anteriores de la página pueden seguir leyendo el mismo servicio. Los enteros positivos identifican números disponibles y los negativos, números no disponibles. `privado.catalogo_premios` proyecta los campos públicos y aplica la regla de sorpresa de cada página. La RPC administrativa actualiza solo las opciones solicitadas sobre la fila de su propietaria.
- **Precios y admisión públicos.** La migración 23 añade `precio_normal`, `precio_vigente`, `precio_en_vivo`, `descuento_en_vivo` y `ofertas` a la misma RPC según el estado de la rifa y la opción de mostrar precios. Las ofertas publicadas incluyen cantidad, precio, ahorro en soles y porcentaje. La RPC usa `ofertas_vigentes` y `cotizar_numeros` para comprobar que el paquete se aplique para esa cantidad y que haya inventario. En vivo, `premios_pendientes` cuenta filas pendientes cuando la publicación de premios está habilitada. `admite_nuevas_ventas` requiere inventario y, durante el sorteo, apertura y un destino de admisión según `privado.destino_venta_sorteo`. `precio` y el inventario mantienen su contrato anterior.
- **Emisión.** `boleto` conserva la emisión individual; `boleto_grupo` identifica la pareja rifa–participante. `plantilla_boleto` y `configuracion_transmision` suministran el diseño y el lugar vigentes. Las rutas públicas `/boleto/:token` y `/rifa/:token` llaman a `supabase/functions/consultar-boleto/index.ts`, que valida la consulta, limita su frecuencia e invoca la RPC `consultar_boleto`.
- **Origen público.** Las dos Edge Functions usan `_shared/cors.ts` para responder a `OPTIONS` y reflejar solo orígenes autorizados, con `Vary: Origin` y `Cache-Control: no-store`. `VITE_PUBLIC_BASE_URL` es la base de los enlaces públicos que genera el frontend y de los QR y mensajes que los incluyen. Disponibilidad consulta cada diez segundos mientras la pestaña está visible. El sorteo y el historial de resultados del panel usan RPC y vistas autenticadas.
- **Sorteo.** `premio_rifa` define los premios y rondas. `participacion_sorteo` vincula detalles pagados con el evento; `extraccion_sorteo` registra selecciones y `resultado_sorteo` los ganadores. `auditoria` conserva cambios críticos. La migración 16 añade el conjunto elegible por extracción. Desde la 17, la RPC `configurar_participacion` guarda `rifa.incluir_numeros_sin_pagar` antes del inicio. La vista `vw_asignaciones_elegibles` reúne los números según su asignación vigente. Alimenta la vista previa, el inicio y los candidatos por premio. Cada extracción fija `id_persona` para las reglas de repetición y el historial, incluso si vence la reserva. La consulta `resumen_candidatos` también informa del estado de la rifa, la cantidad de extracciones y el último premio extraído para sincronizar el historial entre pantallas.
- **Incorporación de ventas en vivo.** `rifa.incorporacion_ventas_sorteo` se configura antes del inicio. «A partir del siguiente premio» fija el corte al presentar cada premio, y `venta.orden_primer_premio` registra desde qué premio puede entrar cada nueva compra. La fila de la rifa se bloquea transaccionalmente tanto al registrar ventas como al presentar un premio o extraer un número. La primera extracción guarda las asignaciones elegibles con sus titulares. Las rondas posteriores parten de ese conjunto y aplican las exclusiones por números ya extraídos en el mismo premio. `resumen_candidatos` informa del bloqueo y de la disponibilidad de premios para nuevas ventas. `registrar_venta_en_vivo_cotizada` devuelve la participación de los números en la misma transacción de alta. El historial de la primera extracción permite consultar los números que entraron al premio.
- **Dependencias de presentación.** `qrcode` genera QR; `html-to-image`, `jspdf` y `fflate` producen PNG, PDF y ZIP. La interfaz utiliza CSS, Tailwind y Lucide. WhatsApp se abre con un mensaje preparado o mediante las funciones nativas de compartir del dispositivo.

## Entornos y pruebas

Las definiciones SQL evolucionan en `supabase/migrations/`; al revisar una función busca también sus redefiniciones posteriores. `supabase/manual/` contiene la autorización de administradoras, la programación de reservas y la verificación. `supabase/desarrollo/` contiene datos de ejemplo. La configuración de conexión y el orden de instalación están en [README.md](README.md).

[Pruebas SQL](pruebas/base.test.mjs) levanta PostgreSQL temporal con dos conexiones y servicios mínimos de Auth y Storage. [Pruebas de interfaz](pruebas/interfaz/flujos.spec.ts) recorre la aplicación con Playwright y respuestas simuladas de Supabase. El alcance de la última comprobación registrada figura en [CHANGELOG.md](CHANGELOG.md).

**Método de pago por rifa.** La migración 20 añade `tipo_metodo_pago`, `nombre_metodo_pago` y `referencia_pago` a `rifa`. El tipo nulo deshabilita la publicación. La sobrecarga de `guardar_rifa_ofertas` guarda la configuración en la misma transacción y conserva la firma anterior. Las RPC públicas proyectan el método vigente mediante `privado.metodo_pago`. El boleto obtiene su saldo de las ventas pendientes y de las reservas vigentes emitidas, cotizadas con sus condiciones pactadas. El editor, la tarjeta pública y la franja exportable comparten `src/metodo-pago.tsx`.
## Fuentes financieras de Reportes

- `fuentes_reportes` consulta un alcance por rifa y estado actual en una sola instantánea de PostgreSQL. La función usa `security invoker` y las políticas de propietaria. Entrega conjuntos separados por entidad en un objeto JSON, de modo que el límite de filas de PostgREST no recorta los totales. El navegador conserva la instantánea al cambiar de pestaña o de fechas, pagina las tablas y usa la misma fuente para la exportación completa.
- Reportes conserva su estado de consulta en memoria mientras la sesión administrativa navega a una ficha de rifa, operación, boleto o perfil autorizado. Los controles compartidos guardan el tamaño y la página por listado. Los agregados y las exportaciones reciben los registros antes de paginar. Los paneles reutilizan el diálogo nativo y las rutas de gestión existentes.
- `src/cronologia-reportes.ts` selecciona la fecha del evento y compara instantes con un desempate estable. La capa de presentación lo aplica antes de paginar. El cálculo financiero mantiene el mismo alcance y conserva las fechas originales de cada registro.
- `src/resumen-reportes.tsx` lee el balance y el rendimiento de las ventas vigentes hasta la fecha final. `src/reportes-bajas.tsx` cuenta cada identificador de venta una vez para conciliar devoluciones, incluso si tiene varios ajustes. Reutilizan la instantánea, sin nuevas RPC. Para eventos simultáneos, `id_reserva_origen` vincula la conversión con la venta derivada.
- Rentabilidad usa el mismo balance en céntimos que las otras vistas y Excel. Mis ganancias usa el resultado ajustado y resuelve la recuperación con neto disponible e inversión registrada. Gastos e inversión envía los cambios a las RPC de costos y gastos existentes y presenta las revisiones guardadas.
- Ganadores y Rentabilidad consultan `vw_premios_rifa` para las fichas visuales. Las fechas y extracciones proceden de `fuentes_reportes`. La vista de fichas permite acceder a fotos y reglas actuales. Los resultados históricos se limitan a los datos conservados para el corte.
- `costo_premio_historial` conserva importe nullable, fecha de adquisición, momento de registro y responsable por premio. `vw_costos_premio` entrega a su propietaria la revisión vigente. Los contratos de premios usados por boletos, difusión y sorteo se mantienen separados de esta vista. Las claves foráneas impiden borrar un premio o rifa con historial financiero asociado.
- `gasto_rifa` conserva el gasto vigente. `historial_gasto_rifa` guarda valores anterior y nuevo, acción, motivo, fecha, responsable e identificador de solicitud. El RPC registra el cambio y su historial en una transacción. Valida la revisión previa en ediciones y anulaciones.
- `compromiso_devolucion` conserva versiones del acuerdo por venta. Los abonos de una reserva conservada ya se registran en la venta vinculada por `id_reserva_origen`. `movimiento_devolucion` guarda cada desembolso por separado con fecha efectiva y referencia al acuerdo. El dinero disponible descuenta las devoluciones del esquema previo. La transacción de baja guarda el acuerdo y libera los números con el mismo bloqueo de rifa que las operaciones existentes. Los desembolsos posteriores y los reintentos usan ese bloqueo e identificadores únicos.
- Los nuevos datos financieros tienen lectura mediante RLS por propietaria. Las escrituras pasan por RPC autorizadas y las tablas quedan fuera de las consultas públicas. Los pagos, los ajustes y las devoluciones anteriores alimentan Reportes a través de sus identificadores originales.

## Fuentes comerciales de Reportes

- La migración 26 amplía la firma existente de `fuentes_reportes` con el objeto `comercial` en la misma instantánea de PostgreSQL. Conserva la consulta financiera como `fuentes_financieras_reportes`. La función que usa el motor privado de cotización filtra por `rifa.id_perfil=auth.uid()` y concede acceso únicamente a `authenticated`.
- Las ventas reutilizan `precio_base`, `ofertas_originales`, los detalles por número y las versiones de `ajuste_venta`. Las reservas usan las tarifas pactadas verificables. La auditoría distingue altas directas en vivo de conversiones y aporta el precio normal del inicio y cierre del sorteo. Los importes reconstruidos se contrastan con los totales de cada versión. Las ofertas históricas se agrupan por rifa, cantidad y precio pactados.
- `src/comercial.ts` concentra los cálculos en céntimos. `src/tablas-comerciales.ts` comparte las tablas con la interfaz y el XLSX. La proyección usa el inventario actual, la admisión oficial durante el sorteo y paquetes que el motor aplica al cotizar la cantidad del paquete. El simulador opera con estado temporal del navegador.

**Cobros y comunicaciones privadas.** La migración 27 expone las reservas cobrables mediante `vw_cobros_reserva`, una vista `security_invoker` que conserva la identidad de la reserva, la cotización pactada y el saldo neto de su venta vinculada. `recordatorio_pago` usa claves foráneas a reserva, venta opcional y perfil. La RLS permite leer a la propietaria. La inserción se realiza mediante `confirmar_recordatorio_pago`, con bloqueo compartido con las mutaciones de la rifa, revalidación de saldo e idempotencia por UUID. Los enlaces públicos conservan sus contratos.

## Juegos intercambiables (Bloque A)

### Punto de partida

- En el sorteo oficial, `src/sorteo.tsx` coordina las consultas de candidatos e historial, la extracción y su reintento. PostgreSQL valida la elegibilidad, ordena por `orden_sorteo`, congela candidatos por premio, aplica las reglas de repetición por persona o número y registra cada extracción. La ganadora es la ronda configurada en `numero_extraccion_ganadora`. El lienzo recibe números y resultado. El [diagnóstico de la etapa 1](docs/SORTEO_ETAPA_1.md) explica la corrección del parpadeo y el ciclo Canvas 2D.
- El laboratorio determina en memoria la siguiente ronda y sus elegibles, excluye ganadores anteriores y excluye todas las extracciones del premio en curso. Cada número representa un participante ficticio. En la regla de tres rondas, la tercera gana y los números descartados pueden entrar al premio siguiente. El progreso y la hora de cada resultado residen en el ensayo.

### Responsabilidades y ciclo

| Capa | Responsabilidad |
| --- | --- |
| `ensayo-sorteo.ts` | Orden, rondas, elegibilidad, selección local y registro por premio, ronda, número, fecha e identificador de juego. Conserva el resultado elegido durante toda la presentación. |
| `juegos-sorteo.ts` y `catalogo-juegos.tsx` | Contrato React de escenario, estados visuales, calidad, duración, celebración, métricas y catálogo. Una ficha disponible carga un componente con una señal cancelable. Una ficha deshabilitada solo aporta metadatos. |
| `controlador-juegos.tsx` | Serializa cargas, valida disponibilidad y permiso de cambio, espera a que el módulo confirme que está listo y cruza las escenas en aproximadamente 300 ms. Conserva la escena anterior hasta el relevo. El módulo entrante se prepara en reposo con `activo=false` y puede pintar un fotograma estático. Solo la escena con `activo=true` puede programar animación. Un fallo de preparación, una cancelación o la pérdida del permiso durante el relevo conserva el juego anterior. El plazo de preparación es de 10 segundos. Los avisos emitidos durante el montaje se procesan con el papel confirmado de la escena. Un fallo al activarse el juego muestra el respaldo sin alterar el resultado. |
| `catalogo-juegos.tsx`, `tombola.tsx` y `motor-tombola.ts` | La esfera traduce las fases a las propiedades de la tómbola. Conserva el atlas, posiciones, Canvas 2D, RAF, redimensión, pausa por visibilidad, calidad adaptativa y métricas cada segundo. React libera los recursos al desmontar. Si se pierde el contexto, el laboratorio usa una imagen y el resumen textual del resultado. |
| `laboratorio-sorteo.tsx`, `selector-juegos.tsx` y `resultado-juego.tsx` | El organizador prepara, extrae y decide cuándo continuar. El escenario y el resumen se comparten por juego. Vista limpia en pantalla completa, controles fuera de la presentación, historial plegable y diálogo nativo. |
| `sonido-sorteo.ts` y `celebracion-sorteo.tsx` | El laboratorio reutiliza un contexto de audio para los tonos de extracción y victoria. La celebración visual ya la comparten la esfera oficial y la del laboratorio, con movimiento reducido y confeti configurable en el ensayo. |

El ensayo pasa de configuración a listo, mezcla, salida y registro en memoria. Las extracciones descartadas vuelven a quedar listas para la ronda siguiente sin habilitar el selector. Una ganadora queda visible hasta que el organizador continúe o confirme un cambio. El último premio pasa a finalizado. El modo automático del laboratorio es una acción explícita y se pausa al confirmar un juego o al continuar manualmente. Los bloqueos de operación se aplican en el controlador y en el reductor del ensayo.

### Incorporar la ruleta en el Bloque B

1. Implementar un componente de escenario para `wheel` que reciba candidatos, duración, calidad y número resuelto en `salida`. La animación debe terminar en ese número.
2. Cambiar la ficha a disponible después de validarla. Usar `import()` en `cargar`, respetar la señal al preparar recursos y avisar con `alPreparar` cuando exista un fotograma estable. Invocar `alFallar` si el recurso o el motor se interrumpen.
3. Programar animación solo con `activo=true` y cuando la fase lo requiera. Pausar al ocultar la pestaña, adaptarse al contenedor y cancelar RAF, observadores y eventos al desmontar. Reutilizar el resumen, el tono de victoria y la celebración. Validar el relevo físico y visual con esfera y ruleta en ambos órdenes, en móvil y en proyección.

La [presentación oficial](#presentación-oficial-y-recuperación-bloque-c) utiliza este controlador con un adaptador a PostgreSQL.

### Medición y revisión local

El [README](README.md#probar-el-laboratorio-de-sorteos) explica cómo abrir el laboratorio con Auth simulado. Ejecuta `npm run test:interfaz -- laboratorio-sorteo --grep Controlador` con Edge para probar cambios, bloqueos, cancelación y recursos con módulos ficticios de prueba. Para una comparación repetible, asigna `RIFAPES_MEDIR_LAB=1` y ejecuta `npm run test:interfaz -- laboratorio-sorteo --grep 'Muestra local' --repeat-each=2`. La prueba toma una lectura de FPS, intervalo p95, calidad y heap JS en Edge headless, a 1280 × 720 con 150 pelotas. La lectura de heap depende del muestreo del navegador. GPU, retención de memoria prolongada y equipo de proyección requieren mediciones separadas.

En Windows con Edge 158 headless se tomaron dos lecturas por versión, unos cuatro segundos después de iniciar la mezcla. La calidad automática se mantuvo en alta.

| Lectura | Base 860958b | Bloque A |
| --- | ---: | ---: |
| FPS actuales | 60,0 en ambas muestras | 60,0 en ambas muestras |
| Intervalo p95 | 16,8 ms | 16,7–16,8 ms |
| Heap JS informado por la página | 26,1 MiB | 26,5–26,8 MiB |

La cadencia fue equivalente en estas muestras. El heap instantáneo, tomado del navegador, solo describe esas lecturas y no permite determinar retención de memoria.

La suite de interfaz aprobó 86 recorridos con Supabase simulado, incluidas ambas modalidades oficiales de incorporación y los recorridos del laboratorio. La medición optativa se ejecutó por separado. PostgreSQL temporal y CORS aprobaron 52 comprobaciones. En un checkout que contenga otros worktrees bajo `output/`, usa `npm run lint -- --ignore-pattern 'output/**'` para evaluar solo este repositorio. También se ejecutó `npm run build` con TypeScript y Vite.

Para revertir el Bloque A en su rama, aplica `git revert` al commit «Preparar juegos intercambiables en el laboratorio de sorteos». Para abrir la versión anterior de la celebración oficial conservando este trabajo, usa `git switch codex/celebracion-sorteo-oficial`. El Bloque A se revierte en el cliente, sus recursos, sus pruebas y su documentación.

### Auditoría final del Bloque A

El 10 de diciembre de 2026 se reprodujeron en Edge dos fallos con adaptadores de prueba. El relevo se completaba después de retirar el permiso y un fallo emitido durante la activación podía procesarse como fallo de preparación y perderse. Las pruebas de regresión validan la cancelación y el respaldo, el intercambio en ambos sentidos, la conservación de candidatos, y la liberación de la escena y de las cargas canceladas. También se tomaron muestras del lienzo durante la mezcla, la salida y el resultado. El código de los módulos ficticios queda fuera de la compilación de producción.

La suite de interfaz aprobó 89 recorridos con Supabase simulado. La prueba optativa de rendimiento se ejecutó aparte en Edge headless con 150 pelotas. Las dos muestras dieron 60,0 FPS y un intervalo p95 de 16,8 ms. El heap instantáneo fue de 26,7 y 26,8 MiB. PostgreSQL temporal y CORS aprobaron 52 comprobaciones. Pasaron TypeScript, Vite y ESLint con la exclusión local de los worktrees de `output/`.

## Ruleta de la suerte (Bloque B)

El catálogo carga `wheel` bajo demanda y el laboratorio la monta mediante el mismo controlador del Bloque A. El reductor del ensayo fija la muestra y el resultado antes de comenzar. Durante la mezcla, el contrato entrega el número resuelto y un reloj de tiempo visible. Ese reloj marca también la salida y el registro. La esfera conserva su motor de Canvas, la presentación oficial sigue usando PostgreSQL y la ruleta solo se ofrece en el laboratorio.

`ruleta-geometria.ts` ordena la muestra y divide el círculo en tantos segmentos iguales como números elegibles. Para el segmento de índice `i` entre `n`, el destino es el equivalente de `-2πi/n`. La trayectoria suma cinco vueltas a la diferencia angular positiva entre la posición actual y el destino. Integra rampas cosenoidales de velocidad con una sección uniforme. A 6,5 segundos, acelera durante 1,5, gira a velocidad constante hasta 3,5, frena hasta 6 y mantiene el número bajo la flecha durante el medio segundo final. Las fases escalan con la duración general. El indicador obtiene su número del ángulo dibujado.

`motor-ruleta.ts` rasteriza el disco en Canvas 2D al cambiar la muestra, las dimensiones, la calidad o el contorno de ganador. Durante el giro actualiza la transformación y el indicador con un RAF. La calidad automática reduce la resolución por pasos y la baja limita el giro a 30 FPS. El disco permanece quieto en espera. Al preparar otra extracción, se redistribuye la lista vigente manteniendo el ángulo. Al cambiar de juego se conserva solo el ángulo final de la ruleta en la sesión del ensayo. El controlador precarga el siguiente escenario y lo funde en unos 300 ms. Los observadores, escuchas, animaciones y recursos del lienzo se liberan al desmontar.

La ruleta usa el mismo contexto de audio del ensayo. El inicio tiene un tono breve, el paso bajo la flecha produce clics limitados por frecuencia y el resultado usa el tono compartido. El número y la celebración se muestran a partir del resultado confirmado. Ante pérdida del lienzo, el resumen común conserva ese resultado. La preferencia de movimiento reducido deja quieto el disco y muestra directamente el resultado.

La alternancia automática se activa de forma explícita en el laboratorio. El selector manual y la acción de continuar preparan el premio siguiente y esperan una nueva orden. El historial conserva el identificador de juego por ronda. Véase [la integración oficial](#presentación-oficial-y-recuperación-bloque-c) para la recuperación tras recarga y la persistencia por premio.

### Verificación local

La prueba matemática se ejecuta con `npm test`. Verifica todos los destinos para los tamaños de 1 a 150 contemplados, listas no consecutivas, candidatos retirados, varios ángulos iniciales y la trayectoria a diferentes FPS y duraciones. Para probar el selector y los recorridos funcionales, usa `npm run test:interfaz -- laboratorio-sorteo incorporacion-sorteo`. Las pruebas cubren el relevo en ambos sentidos, el bloqueo durante las rondas, la pausa por visibilidad, los tonos de Web Audio, la presentación móvil, la pantalla completa y la recuperación del mismo resultado ante fallo gráfico.

Para repetir la comparación local de ambos motores, asigna `RIFAPES_MEDIR_LAB=1` y ejecuta `npm run test:interfaz -- laboratorio-sorteo --grep 'Muestra local' --repeat-each=2`. La medición usó Edge headless a 1280 × 720, DPR 1, 150 números, calidad automática y sonido desactivado. Se tomaron dos muestras por juego durante el giro.

| Medición | Esfera antes del Bloque B | Esfera con Bloque B | Ruleta |
| --- | ---: | ---: | ---: |
| FPS actuales | 60,0 | 60,0 | 60,0 |
| Intervalo p95 | 16,8 ms | 16,8–16,9 ms | 16,8–17,0 ms |
| Heap instantáneo de la página | 26,7–26,8 MiB | 27,0–27,1 MiB | 25,2 MiB |

La calidad baja de la ruleta se validó en el recorrido de pausa. El ensayo de 25 premios con reloj y animación reales se activa con `RIFAPES_ESTRES_LAB=1` y `npm run test:interfaz -- laboratorio-sorteo --grep 'animación y reloj reales'`. La verificación en el equipo de proyección queda pendiente.

El estrés con reloj real completó 25 premios con 150 números, 24 relevos y extracciones de 0,5 segundos. El observador registró dos lienzos como máximo durante la preparación, cero muestras sin lienzo y el monitor terminó con cero ciclos activos. El heap del proceso JS tras solicitar recolección pasó de 9,06 a 11,32 MiB. La segunda lectura incluye el módulo de la ruleta que se cargó durante el ensayo y el historial generado. Estas lecturas no miden GPU ni establecen una tendencia de retención.

Una muestra adicional de la ruleta en calidad baja registró 30,0 FPS y un p95 de 33,5 ms. En Node pasaron 56 comprobaciones, incluidas las cuatro de geometría, PostgreSQL temporal y CORS. En Edge con Supabase simulado pasaron los 75 recorridos ajenos al laboratorio y los 23 recorridos del laboratorio final. La primera corrida general había recogido tres títulos de estrés anteriores a un cambio del archivo de pruebas. Los tres casos y el nuevo caso de tres rondas pasaron en la corrida final del laboratorio. TypeScript, Vite y ESLint con la exclusión local de `output/**` pasaron.

### Auditoría del Bloque B

La prueba de alineación lee la transformación aplicada a la rueda en treinta fotogramas reales. Tras retirar un número de prueba, compara el segmento bajo la flecha con el indicador y comprueba el contorno dorado en el lienzo. El ensayo conserva el resultado y el historial ante pérdida de contexto. Si el reloj alcanza un plazo con la pestaña oculta antes de recibir el evento de visibilidad, espera a que vuelva a estar visible. El aviso de fallo pertenece a la escena afectada. El diagnóstico conserva el recuento al pasar a un juego operativo.

Pasaron 27 recorridos de Playwright con Supabase simulado, incluidas las dos modalidades oficiales de incorporación. El estrés adicional con reloj real completó 25 premios y 24 relevos con cero muestras sin lienzo y cero ciclos activos al finalizar. Pasaron 56 pruebas de Node con PostgreSQL temporal, CORS y geometría, además de TypeScript, Vite y ESLint con la exclusión de `output/**`.

En Edge headless con 150 números, ambos motores registraron 60,0 FPS y 16,8 ms p95 en dos muestras por juego. La esfera dio 30,0 FPS y 33,4 ms p95 en calidad baja. La prueba de rendimiento exige lecturas numéricas para detectar muestras incompletas. La revisión en el equipo de proyección permanece pendiente.

## Presentación oficial y recuperación (Bloque C)

La referencia de Git para la versión anterior es `origin/main` en `860958b`. El laboratorio ensaya en memoria. En la pestaña oficial, `Sorteo` adapta las consultas y los RPC de Supabase al controlador, al selector y a los mismos motores gráficos. La barra compartida vive dentro del elemento de pantalla completa. Si el navegador rechaza esa API, el mismo elemento pasa a una vista ampliada. El reloj visible pausa la fase y ambos motores conservan las posiciones. El contexto de audio se suspende durante la pausa.

El motor anterior ya seleccionaba en PostgreSQL con `gen_random_bytes`, fijaba la muestra de candidatos y guardaba la extracción y el ganador en una transacción con bloqueo de rifa. Conserva la elegibilidad, incorporación de ventas, exclusión por persona o número, reglas de rondas y orden de premios. Antes, la interfaz conservaba el identificador de reintento en memoria y hacía una consulta separada para obtener el número. El nuevo RPC devuelve el número, la muestra y el identificador de extracción junto con el juego registrado.

La migración 28 agrega la preferencia `rifa.juego_sorteo` y la metadata `extraccion_sorteo.juego_sorteo` y `presentada_en`. Las extracciones anteriores conservan sus valores y pueden aparecer sin etiqueta de juego. La preferencia queda separada del juego fijado en la primera ronda. El RPC de selección delega en el motor previo, conserva su idempotencia y marca la presentación pendiente antes de liberar el bloqueo. Hay una sola presentación pendiente por sorteo. La barrera impide abrir el premio siguiente, realizar otra extracción, cambiar el juego o cerrar mientras falte presentar el número, incluso al llamar al RPC anterior. La confirmación de presentación es idempotente. Las funciones con escrituras validan la propietaria mediante `bloquear_rifa`. Las consultas del resultado y el historial usan las políticas RLS existentes.

El navegador conserva el identificador de la solicitud antes de enviarla. Si no llega la respuesta, puede consultar la ronda persistida o reintentar con el mismo identificador. Una respuesta tardía o una solicitud concurrente sobre la misma ronda queda sujeta al orden y a la unicidad que valida PostgreSQL. La reapertura reconstruye desde el historial la última extracción y permite confirmar un resultado ya guardado. Tras perder conexión con un número confirmado, la animación puede terminar localmente y la presentación queda pendiente de confirmar cuando se recupere el acceso.

### Validación local del Bloque C

`npm test` ejecutó 58 pruebas, incluidas dos conexiones reales a PostgreSQL temporal, una rifa completa por motor y compatibilidad con el historial anterior. En dos muestras por juego en Edge headless a 1280 × 720 con 150 números, ambos registraron 60,0 FPS en calidad alta. El intervalo p95 fue de 16,7–16,8 ms en la esfera y 16,8 ms en la ruleta, frente a 16,8 ms en ambos motores durante la auditoría del Bloque B. El heap instantáneo estuvo entre 24,7 y 24,8 MiB en la esfera y entre 26,2 y 26,3 MiB en la ruleta. Son lecturas de navegador y no incluyen memoria de GPU ni retención prolongada.

En la corrida general de Edge pasaron 101 recorridos, dos mediciones optativas se ejecutaron aparte y dos recorridos de reservas requirieron actualizar sus aserciones al nuevo historial. Ambos pasaron al repetirlos en escritorio y móvil. El estrés con reloj real completó 25 premios y 24 cambios de juego sin muestras vacías ni ciclos activos al terminar. El heap tras recolección pasó de 9,08 a 11,38 MiB. El ensayo incluye la carga diferida de la ruleta y el historial generado.

### Publicación y reversión del Bloque C

1. Probar con un Supabase aislado y una rifa ficticia. Revisar en el equipo del evento la proyección, el audio, el selector y la recuperación. Verificar el estado antes de aprobar el despliegue.
2. Después de autorización expresa, identificar el commit desplegado y respaldar el proyecto. Confirmar que no hay eventos en curso y que están aplicadas las migraciones hasta `20261203000100_recordatorios_pago.sql`. Aplicar completa `20261210000100_presentacion_sorteo.sql` y verificar los RPC y la lectura histórica con el frontend anterior.
3. Publicar el frontend después de la migración. Durante una reversión, detener nuevas extracciones y recuperar y confirmar cada presentación pendiente desde el frontend nuevo. El control administrativo puede comprobar si hay pendientes con `select id_sorteo, id_extraccion from public.extraccion_sorteo where juego_sorteo is not null and presentada_en is null;`. Volver a publicar la compilación estable cuando no queden pendientes. Conservar el esquema aditivo y los registros oficiales.
