# RifaPes 1.0

Aplicación privada para hasta dos administradoras, cada una con sus propias rifas. Cada rifa tiene participantes, premios, reservas, ventas en soles, pagos manuales y un sorteo oficial. Cada número conserva su registro individual y cada participante recibe un comprobante agrupado por rifa. Los boletos se consultan en `/boleto/:token`. La disponibilidad se comparte en `/disponibilidad/:token`.

## 1. Preparar Supabase

Usa un proyecto dedicado. Si ya tienes información en el proyecto que pensabas usar, primero revisa las tablas con `select schemaname, tablename from pg_tables where schemaname='public' order by tablename;`. Antes de aplicar las migraciones sobre una base con datos, revisa los posibles conflictos y conserva una copia.

En **SQL Editor → New query**, pega y ejecuta **un archivo completo a la vez**, en este orden. Espera el resultado correcto de cada archivo. Cada uno utiliza una transacción. Si falla, conserva el mensaje y corrige la causa antes de continuar. Lleva registro de los archivos ejecutados si usas SQL Editor.

| Orden | Archivo dentro de `supabase/migrations/` | Contenido |
|---|---|---|
| 1 | `20261123000100_estructura.sql` | Tablas, RLS, claves, índices y extensión pgcrypto |
| 2 | `20261123000200_operaciones.sql` | Alta de rifas, premios, números, operaciones comerciales y emisión |
| 3 | `20261123000300_sorteos_consultas.sql` | Sorteos, auditoría, vistas y consulta limitada de boleto |
| 4 | `20261123000400_integridad_archivos.sql` | Integridad entre rifas, bloqueo de configuración y bucket de imágenes |
| 5 | `20261123000500_limite_consultas.sql` | Límite de consultas públicas |
| 6 | `20261123000600_eliminar_borrador.sql` | Eliminación de rifas sin movimientos |
| 7 | `20261123000700_plantilla_vigente.sql` | Aplicar la plantilla actual en la consulta pública de boletos ya emitidos |
| 8 | `20261123000800_premios_destacados.sql` | Premios destacados y datos vigentes al consultar el boleto |
| 9 | 20261123000900_fotos_boleto.sql | Fotos opcionales de premios |
| 10 | 20261123001000_eliminar_persona.sql | Eliminar participantes sin historial de ventas o reservas |
| 11 | 20261123001100_dos_administradoras.sql | Segunda administradora y auditoría por propietaria |
| 12 | 20261123001200_emision_y_premios.sql | Emisión desde reservas o ventas, prioridades sin tope, responsable de abonos y puestos |
| 13 | 20261124000100_grupos_ofertas_anulacion.sql | Comprobantes agrupados, ofertas por operación, ajustes y anulación con devolución |
| 14 | 20261124000200_plataforma_meet.sql | Google Meet y modalidad en la consulta pública |
| 15 | 20261124000300_ubicacion_presencial.sql | Ubicación opcional de Google Maps para el mensaje presencial |
| 16 | 20261124000400_operaciones_en_vivo.sql | Reservas opcionales, anulación trazable, catálogo público y ventas durante el sorteo |
| 17 | 20261125000100_participacion_sin_pago.sql | Participación de ventas con saldo y reservas vigentes por rifa |
| 18 | 20261125000200_disponibilidad_publica.sql | Disponibilidad pública por rifa y catálogo compartido |
| 19 | 20261125000300_estados_disponibilidad.sql | Distingue reserva y compra o emisión en la consulta pública |
| 20 | 20261125000400_metodo_pago_rifa.sql | Configuración de pago por rifa y saldo del boleto público |
| 21 | 20261126000100_reservas_despues_sorteo.sql | Cobro y cancelación de reservas conservadas después del sorteo |
| 22 | 20261129000100_incorporacion_ventas_sorteo.sql | Modalidad de incorporación de ventas y conjunto persistente de participantes por premio |
| 23 | 20261129000200_precios_disponibilidad.sql | Precios, ofertas, premios pendientes y admisión en disponibilidad pública |
| 24 | 20261130000100_gestion_financiera.sql | Historial privado de costos y gastos, acuerdos y desembolsos de devolución |
| 25 | 20261130000200_fuentes_reportes.sql | Consulta administrativa de reportes y totales de devolución en las fichas existentes |
| 26 | 20261130000300_rendimiento_comercial.sql | Cotizaciones históricas e inventario para el rendimiento y la proyección comercial |
| 27 | 20261203000100_recordatorios_pago.sql | Registro privado de recordatorios de pago |
| 28 | 20261210000100_presentacion_sorteo.sql | Juego por rifa y extracción, confirmación de presentación y recuperación |
| 29 | 20261210000200_cajas_misteriosas.sql | Identificador de Cajas misteriosas en la preferencia, el RPC y las extracciones |
| 30 | 20261210000300_maquina_garra.sql | Identificador de Máquina de garra en la preferencia, el RPC y las extracciones |

Aplica las migraciones pendientes en orden hasta la 30. En las rifas anteriores se seleccionan inicialmente hasta cinco premios según el orden del sorteo. En rifas activas puedes cambiar esa selección desde **Premios**. Al mover un destacado a una prioridad ocupada, ambos intercambian sus posiciones en el boleto.

Para WhatsApp abre un boleto, personaliza el mensaje y prepara la imagen. El selector del dispositivo permite elegir WhatsApp si admite archivos. También puedes descargar el PNG y adjuntarlo al mensaje preparado.

El boleto muestra el nombre y número de emisión, junto a la fecha, foto y premios vigentes. El teléfono aparece en la copia que genera la administradora. La consulta pública por QR omite el teléfono. Descarga de nuevo los archivos para distribuir los cambios.

La instalación espera que pgcrypto esté en el esquema `extensions` estándar del proyecto. Puedes comprobarlo con `select extnamespace::regnamespace from pg_extension where extname='pgcrypto';`.

## 2. Dar acceso a la administradora

1. En **Authentication**, habilita correo y contraseña y desactiva el registro de nuevos usuarios. La configuración local equivalente está en `supabase/config.toml`.
2. En **Authentication → Users**, crea tu cuenta con correo confirmado y copia el **User UID**.
3. Abre `supabase/manual/01_autorizar_administradora.sql`, reemplaza el UUID de ceros por ese UID y ejecútalo en SQL Editor. La autorización usa metadatos de aplicación controlados por el servidor. Para autorizar a la segunda administradora en el mismo sitio, repite los pasos 2 y 3 con el UID de su cuenta. Ambas usan el mismo proyecto de Supabase y cada una ve únicamente sus datos.
4. Habilita la integración **Cron** de Supabase. Ejecuta `supabase/manual/02_programar_reservas.sql` para liberar reservas vencidas cada minuto. Las asignaciones también comprueban el vencimiento dentro de la transacción.
5. Ejecuta `supabase/manual/03_verificar.sql`. Debes ver RLS activo en las tablas de RifaPes, uno o dos perfiles autorizados, un trabajo Cron activo y el bucket `rifafacil-imagenes` con un límite de 5 MiB. El bucket público está destinado a imágenes de premios y fondos. Sube los recursos desde la cuenta autorizada.

Opcionalmente, en un proyecto de desarrollo, `supabase/desarrollo/semilla.sql` crea una persona y una rifa de ejemplo. Ejecútalo una vez. Las pruebas automáticas usan su propia base temporal.

## 3. Habilitar la consulta pública

Despliega **consultar-boleto** y **consultar-disponibilidad** desde la carpeta del proyecto para incluir el módulo de `supabase/functions/_shared/`. El código usa Deno y la clave interna que Supabase proporciona a las funciones. El navegador solo necesita la clave pública.

Con Supabase CLI instalada, desde la carpeta del proyecto:

```sh
supabase login
supabase link --project-ref TU_PROJECT_REF
supabase functions deploy consultar-boleto --no-verify-jwt
supabase functions deploy consultar-disponibilidad --no-verify-jwt
```

La lista CORS común permite `https://rifape.pages.dev`, `https://rifapes.netlify.app`, `http://localhost:5173` y `http://127.0.0.1:5173`. La publicación de esta corrección requiere desplegar ambas funciones y usa las variables internas que Supabase ya proporciona. Puedes conservar `ORIGEN_APLICACION` como origen adicional exacto, sin barra final. En desarrollo, Vite reenvía las consultas públicas de rifas, boletos y disponibilidad al Supabase de `VITE_SUPABASE_URL` desde el mismo origen local.

Las dos funciones validan el UUID y comparten un límite de 60 consultas por minuto y por clave de origen. Cada una llama exclusivamente a su propia consulta SQL. Comprueba el comportamiento del encabezado del proxy en el despliegue. Si el proxy agrupa varias conexiones bajo una IP, compartirán el límite. El boleto conserva los datos históricos de emisión y se presenta con la plantilla vigente de la rifa. El destino de transmisión se consulta en el momento. Los boletos anulados solo muestran su estado.

## 4. Iniciar la aplicación

Usa Node.js 24 LTS y npm. Copia `.env.example` a `.env.local`. Completa `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` con el Project URL y la publishable key de Supabase. Deja `VITE_PUBLIC_BASE_URL` vacío en desarrollo si quieres generar enlaces hacia el servidor local. Reinicia Vite después de modificar estas variables.

```sh
npm ci
npm run dev
```

Abre la dirección que indica Vite. Entra con tu cuenta, crea una rifa y agrega sus premios en el orden de revelación. Registra participantes desde el menú lateral o desde la selección de números. Al guardar la plantilla, los cambios de presentación se aplican también a los boletos emitidos. Vuelve a descargar las imágenes o PDF que quieras actualizar.

### Probar el laboratorio de sorteos

Ejecuta `npm run dev` con las variables de un Supabase local o de pruebas. Ingresa con un perfil de administradora autorizado y abre **Laboratorio de sorteos** en el menú o visita `/admin/simulador-sorteo` en el puerto que indique Vite. La página abre con la misma interfaz de la pestaña **Sorteo** y un ensayo de 100 números y 25 premios ficticios. **Preparar un nuevo ensayo** permite ajustar el número de participantes, los premios y la regla. Usa **Iniciar sorteo de ensayo** y después **Iniciar extracción**. Puedes alternar juegos entre premios y operar todo el flujo en pantalla completa. El ensayo vive en memoria y se reinicia al recargar la página.

En **Herramientas del laboratorio → Herramientas de diagnóstico** están las extracciones automáticas. Para completar 25 premios alternados, elige 150 números, marca **Alternar juegos entre premios en modo automático**, pulsa **Iniciar** y activa **Extracciones automáticas**.

Para revisar Máquina de garra en el ensayo principal, elige **Cambiar juego → Máquina de garra → Confirmar juego**. Pulsa **Iniciar sorteo de ensayo** y después **Iniciar extracción**. Comprueba que **Número actual** se actualiza al llegar la pelota a la salida. Con **A las tres es la vencida**, usa **Sacar siguiente número** tras cada uno de los dos descartes y abre el historial para comprobar las tres rondas. El laboratorio técnico permite comparar los cuatro juegos con la misma duración y calidad gráfica.

**Preparar rifa de prueba mixta** abre un ensayo con 150 números asignados a participantes ficticios y 25 premios. Mezcla las rondas ganadoras 1, 3, 5 y 10. La configuración queda guardada en ese navegador para la cuenta que preparó el ensayo. Al recargar, el ensayo empieza desde el primer premio. Los números asignados y las extracciones del ensayo se simulan localmente.

Para revisar el escenario, alterna entre esfera y ruleta al completar un premio. Cambia el tema y comprueba la distribución en escritorio, en móvil y en pantalla completa. Revisa el panel del número durante la mezcla, al extraer sin premio y al finalizar una ronda ganadora.

También puedes hacer una revisión interactiva sin cuenta ni proyecto de Supabase. Instala las dependencias con `npm ci` y usa este comando desde PowerShell con Microsoft Edge instalado. Playwright iniciará sesión con un perfil simulado y pausará el navegador en el laboratorio. Reanuda el inspector al terminar para cerrar la prueba.

```powershell
$env:CANAL_NAVEGADOR = 'msedge'
$env:RIFAPES_REVISAR_LAB = '1'
npm run test:interfaz -- laboratorio-sorteo --grep 'desde el menú' --headed
Remove-Item Env:RIFAPES_REVISAR_LAB
```

Para repetir las pruebas del selector, el controlador y la regresión oficial, cierra primero el modo interactivo y ejecuta lo siguiente.

```powershell
$env:CANAL_NAVEGADOR = 'msedge'
npm run test:interfaz -- laboratorio-sorteo incorporacion-sorteo
```

Consulta las responsabilidades de cada módulo, el cálculo de la ruleta y los pasos de medición en [Arquitectura de juegos](ARQUITECTURA.md#ruleta-de-la-suerte-bloque-b). [Diagnóstico de la etapa 1](docs/SORTEO_ETAPA_1.md).

### Probar el sorteo oficial con juegos intercambiables

Usa un Supabase dedicado de pruebas, aplica los archivos de la tabla en orden y configura sus credenciales públicas en `.env.local`. Crea una rifa ficticia con premios y ventas pagadas. Abre **Sorteo**, elige un juego e inicia el sorteo oficial. Entra en pantalla completa y usa **Iniciar extracción**, **Pausar** y **Reanudar**. Tras revelar el número, continúa o abre el selector para el siguiente premio. Para comprobar una reapertura, recarga durante el giro y recupera el número guardado. Ante un resultado incierto, **Consultar estado** comprueba la ronda y **Reintentar la misma operación** conserva el identificador.

Para probar en Windows sin cuenta de Supabase, instala las dependencias y ejecuta las verificaciones con PostgreSQL temporal y Auth simulado.

```powershell
npm ci
npm test
$env:CANAL_NAVEGADOR = 'msedge'
npm run test:interfaz -- presentacion-oficial incorporacion-sorteo laboratorio-sorteo --headed
```

Consulta el [protocolo de integración y recuperación](ARQUITECTURA.md#presentación-oficial-y-recuperación-bloque-c), la [migración de Cajas misteriosas](ARQUITECTURA.md#cajas-misteriosas) y el [procedimiento de publicación y reversión de Máquina de garra](ARQUITECTURA.md#máquina-de-garra).

## 5. Desplegar en Cloudflare Pages

En Cloudflare Pages usa Node 24, `npm run build` como comando y `dist` como directorio de salida. En Producción y Vista previa configura `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` y `VITE_PUBLIC_BASE_URL=https://rifape.pages.dev`. El build usa esa base para los enlaces, QR y mensajes e incluye `public/_headers`. Si la variable de base pública falta en un build de producción, el código usa `https://rifape.pages.dev`. Cloudflare Pages resuelve las rutas directas de la SPA con `index.html`. Conserva publicado el sitio anterior en Netlify para los QR y enlaces emitidos hacia ese dominio. Su configuración sigue en `netlify.toml`.

En Supabase Auth, el dominio de producción es `https://rifape.pages.dev`. Revisa la Site URL y conserva los destinos de redirección de Netlify si los usas en tus flujos de Auth. Para probar consultas directamente desde una vista previa, usa un origen estable y autorízalo explícitamente mediante `ORIGEN_APLICACION` en el Supabase de pruebas. Los enlaces que se compartan desde esa vista previa siguen usando la base pública configurada.

Para validar esta corrección, comprueba `OPTIONS` en las dos funciones desde Cloudflare, Netlify y un origen ajeno. Los orígenes permitidos reciben 204, su propio `Access-Control-Allow-Origin` y `Vary: Origin`. Un origen ajeno recibe 403 en el preflight. Después abre y recarga `/disponibilidad/:token`, `/boleto/:token` y un enlace legado `/rifa/:token`, prueba la actualización periódica de disponibilidad y verifica los resultados desde el panel autenticado. Comprueba también que el QR y WhatsApp nuevos usen el dominio de Cloudflare y que un QR viejo siga abriendo la URL de Netlify.

## 6. Verificación por fase

| Fase | Implementación y comprobación |
|---|---|
| Base de datos | Migraciones ordenadas sobre PostgreSQL temporal con dos conexiones. Los esquemas mínimos de Auth y Storage del entorno de pruebas están en `pruebas/servicios-locales.sql`. |
| Auth, rifas, premios y dashboard | Ruta privada, inicio y cierre de sesión, tema persistido, indicadores y edición. Playwright cubre la creación de rifas y el panel adaptable en ambos temas con API simulada. |
| Participantes y operaciones | Una persona participa en varias ventas. Pruebas SQL de venta simultánea, reserva, conversión, vencimiento, pagos parciales, cancelación, precio histórico y devolución. |
| Boletos | Pruebas SQL de emisión y consulta. Playwright verifica el QR, el enlace y las dos descargas en navegador con un boleto de prueba. |
| Sorteos | PostgreSQL comprueba factibilidad, reglas de ganadores, idempotencia, bloqueo por premio, migración con resultados históricos, 25 premios y concurrencia desde otra conexión. Playwright recorre ambas modalidades de incorporación, las rondas y la reapertura del sorteo. |
| Entrega | TypeScript, ESLint y build de producción. La conexión al proyecto alojado, Cron, Storage y el despliegue se comprueban después de configurar las cuentas. |

```sh
npm run lint
npm run build
npm test
npx playwright install chromium
npm run test:interfaz
```

Como alternativa en Windows con Microsoft Edge instalado, usa PowerShell:

```powershell
$env:CANAL_NAVEGADOR = 'msedge'
npm run test:interfaz
```

Las pruebas de PostgreSQL necesitan poder iniciar un proceso temporal, escribir en la carpeta temporal y escuchar en localhost. Usan un puerto aleatorio y eliminan el clúster al terminar. Para desarrollar en Linux, ejecútalas como usuario normal.

### Prueba final en tu proyecto de desarrollo

1. Inicia sesión, crea una rifa, sube una imagen y verifica su vista previa. Agrega dos premios con extracciones ganadoras 3 y 1.
2. Registra a Alonso, vende 007 y 009 en una venta, cobra el importe completo y abre ambos boletos. Vende 025 reutilizando su ficha.
3. Abre un QR en una ventana privada. Cambia el enlace de transmisión y verifica que «Ver sorteo» tome el destino actualizado. Cancela una venta antes del sorteo y comprueba que sus boletos se muestren anulados. Registra el dinero devuelto cuando corresponda.
4. Crea una reserva corta y comprueba su liberación por Cron. Registra suficientes números pagados para el sorteo. Inicia, extrae, recarga la página y continúa desde el último resultado confirmado.
5. Prueba el enlace público directamente desde el dominio final y las descargas en el móvil que usarás para compartir.

## Decisiones de negocio

- Un número vendido queda ocupado desde la creación de la venta. Puedes emitir desde una reserva o desde una venta con cualquier saldo. Al convertir la reserva se conserva su QR. Por defecto solo participa una venta pagada. En **Configuración → Reglas del sorteo → Incluir Números sin pagar**, guarda la opción antes del inicio para incluir ventas pendientes y reservas vigentes, con o sin boleto emitido. El precio de cada línea se conserva. Una cancelación pagada crea devoluciones pendientes por pago. La recaudación vigente excluye ventas anuladas. Los importes recibidos y las devoluciones pendientes o realizadas se conservan en el historial.
- Las operaciones de cada rifa toman un bloqueo sobre su fila. Los cambios de asignación, los detalles y el estado de cada número se confirman juntos. La base verifica que premio, participante, número y sorteo correspondan a relaciones compatibles.
- Al comenzar se bloquea la edición de premios y reglas. Si se habilitan ventas en vivo, los números se incorporan al registrar la venta si se incluyen los números sin pagar, o al completar el pago con la opción apagada. Cada nueva extracción guarda su propio conjunto elegible. Para un premio por persona, la validación considera el peor caso de que ganen primero las personas con más números. Cada extracción usa bytes aleatorios criptográficos en PostgreSQL y se confirma junto con su resultado. El navegador anima el resultado ya persistido.
- En Premios puedes agregar un sorteo por puestos. Se crean tres premios consecutivos, del tercero al primero. Cada puesto admite foto y usa el mismo registro oficial. Cada selección se inicia manualmente.
- Las imágenes subidas son públicas. Los participantes, ventas y pagos tienen políticas privadas. El nombre impreso en el boleto procede de su emisión. El enlace y el lugar de transmisión reflejan la configuración vigente.

### Envío individual a WhatsApp

En **Boletos → Enviar boleto**, busca por nombre, teléfono o cualquiera de los números del comprobante. Las tarjetas muestran ventas pagadas y reservas vigentes con boleto emitido, incluso reservas sin abonos. Se ordenan del más reciente al más antiguo. La lista se actualiza cada diez segundos mientras la pestaña está visible y al volver a ella.

Selecciona el boleto y abre **Compartir por WhatsApp**. El sistema usa el teléfono del participante. Puedes corregir el destino para ese envío o editar la ficha del participante para guardarlo permanentemente. Prepara la imagen, descarga el PNG y abre el chat con el mensaje preparado. Adjunta el archivo antes de enviar. El enlace público del boleto mantiene privado el teléfono del cliente.

En Android, iOS y escritorio, la opción nativa aparece si el navegador admite compartir ese archivo y el texto por HTTPS. El dispositivo determina las aplicaciones disponibles y la aplicación receptora puede descartar parte del texto. El chat directo funciona en WhatsApp Web o en la aplicación asociada por el dispositivo. [Ayuda de WhatsApp](https://faq.whatsapp.com/5913398998672934) · [Web Share API](https://www.w3.org/TR/web-share/)

Un envío automático de imagen y mensaje al número del cliente requeriría una integración de servidor con WhatsApp Business Platform, cuenta empresarial de WhatsApp, número emisor registrado, identificador de número y token con permiso whatsapp_business_messaging. Requiere consentimiento, y fuera de la ventana de atención de 24 horas se necesitan plantillas aprobadas. Pueden aplicarse cargos según mercado y categoría. Para confirmar entrega se necesitan notificaciones de estado. La aplicación actual usa las opciones del navegador. [Documentación empresarial de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview)

### Probar y publicar la versión agrupada

1. Usa Supabase local o un proyecto de pruebas que tenga las migraciones 1–12 y la función consultar-boleto. En el editor SQL de ese entorno aplica las migraciones 13 a 17 en orden. Con Supabase CLI y una instancia local ya inicializada, usa `supabase migration up --local`.
2. Configura la URL y la clave pública **de pruebas** en .env.local. Ejecuta `npm ci` y `npm run dev`. Un frontend en localhost opera sobre el proyecto al que apuntan estas variables.
3. Configura una rifa a S/ 10 con tres números por S/ 25, vende tres y cobra S/ 15. Verifica saldo S/ 10, compra posterior separada, descarga agrupada y consulta pública. Revisa la anulación y confirma una devolución desde Números y ventas.
4. Tras aprobar las pruebas, conserva un respaldo y aplica las migraciones pendientes hasta la 17 a producción antes de publicar el frontend en Netlify. Mantén la función consultar-boleto y su configuración de origen. Publica desde la rama conectada al sitio y comprueba una URL antigua, una agrupada y el ZIP.

Los QR antiguos conservan su ruta y validación individual. El nuevo QR identifica a la pareja rifa–participante. Los números de ventas adicionales se actualizan en la consulta y en la siguiente descarga; los archivos ya guardados son copias de la fecha de descarga.

### Actualizar a operaciones en vivo

1. En pruebas, sobre la versión 15, ejecuta completo `supabase/migrations/20261124000400_operaciones_en_vivo.sql`. Conserva el cron existente. La versión 15 registraba el precio base de cada reserva y calculaba el descuento al convertirla. La actualización conserva la cotización disponible en ese momento. En las reservas heredadas, contrasta el importe mostrado con lo acordado antes de confirmar la conversión. Las reservas previas mantienen su vencimiento y las rifas comienzan con las ventas en vivo deshabilitadas.
2. En **Configuración → Reglas del sorteo**, habilita ventas durante el sorteo y guarda el precio. Desde dos ventanas abre Números y ventas y Sorteo. Completa un pago durante una extracción y comprueba su incorporación al siguiente conjunto elegible. La pantalla consulta el servidor periódicamente. Los números definitivos y cada ganador se registran bajo el bloqueo de la rifa.
3. Consulta un QR anterior en móvil. Comprueba la lista completa de premios, el lugar y ambas descargas. Las instantáneas de candidatos corresponden a las extracciones posteriores a la migración. Las anteriores conservan sus resultados originales.
4. Tras aprobar las pruebas, guarda un respaldo, aplica la misma migración en Supabase de producción y luego publica el frontend desde la rama conectada a Netlify. Verifica un QR antiguo y uno agrupado. La función Edge consultar-boleto conserva su contrato.

### Actualizar la participación del sorteo

En un proyecto de pruebas con la versión 16, aplica la migración 17 antes de actualizar la interfaz. Las rifas comienzan con la opción apagada. Comprueba la vista previa con una venta pagada, una pendiente y una reserva vigente. Enciende el switch, guarda y comprueba que aparecen las tres. Verifica el historial tras la extracción. Para publicar, confirma el respaldo y la autorización del entorno de destino.

Si al guardar aparece `Could not find the function public.configurar_participacion`, comprueba en el SQL Editor del proyecto al que apunta `VITE_SUPABASE_URL` si existe con `select to_regprocedure('public.configurar_participacion(uuid,boolean)');`. Si devuelve `NULL`, aplica las migraciones pendientes hasta la 17 en orden. Si aparece la función, ejecuta `notify pgrst, 'reload schema';` para actualizar la caché de la API. Después vuelve a guardar la opción antes del sorteo. Las reservas vigentes anteriores se incluyen automáticamente.

[Guía del proyecto, los datos y los mensajes (PDF)](output/pdf/Guia-de-RifaPes.pdf)

### Probar y publicar la disponibilidad pública

1. En Supabase de **pruebas**, aplica las migraciones pendientes hasta la 19. Despliega las funciones del apartado 3 en ese proyecto. Si el frontend de pruebas usa otro origen, configúralo en `ORIGEN_APLICACION`. Apunta sus dos variables `VITE_SUPABASE_*` al mismo proyecto. Para una instancia local inicializada puedes usar `supabase migration up --local` y `supabase functions serve`.
2. Abre **Rifas → tu rifa → Configuración → Enlace y difusión**, habilita el enlace y cópialo. Ábrelo en una ventana privada. Busca 7 y 007, activa el filtro de disponibles y expande los premios. Vende un número y reserva otro en administración. Tras la siguiente actualización comprueba su ocupación y libera la reserva. Un vencimiento se refleja cuando la base libera el número.
3. Cambia cada opción de información visible. Revisa la vista previa y el texto de WhatsApp. Oculta los premios y comprueba también el catálogo del boleto. Regenera el enlace, recarga el anterior y prueba el nuevo. Deshabilítalo y comprueba el resultado desde una ventana privada. En un sitio de pruebas de Netlify abre directamente la ruta, recárgala y verifica los encabezados `X-Robots-Tag` y `Cache-Control`.
4. Para habilitar disponibilidad por primera vez en **producción**, después de validar y autorizar la publicación, confirma el proyecto de destino, respalda la base y aplica las migraciones pendientes en orden. Para la corrección de CORS en un proyecto que ya ofrece disponibilidad, basta con publicar las dos funciones del apartado 3 y el frontend del apartado 5. Comprueba un boleto anterior y un enlace de disponibilidad habilitado expresamente en el sitio final.

### Actualizar desde disponibilidad pública versión 18

En el SQL Editor del proyecto de pruebas ejecuta completo `supabase/migrations/20261125000300_estados_disponibilidad.sql`. Publica el frontend actualizado en el sitio de pruebas. La Edge Function existente consulta la misma RPC y los enlaces emitidos siguen vigentes. Comprueba una reserva antes y después de emitir su boleto, la liberación de su número, el cambio de tema tras recargar y el mensaje de ambos botones de WhatsApp. Tras la validación y autorización, repite el orden en producción.

### Método de pago por rifa

En el entorno de pruebas, aplica la migración 20 después de la 19 y después inicia el frontend actualizado. Las funciones Edge existentes siguen llamando a las mismas RPC. En **Nueva rifa** o **Configuración → Pagos y promociones**, habilita el método, selecciona Yape, Plin u Otros y guarda. Abre un boleto anterior y el enlace de disponibilidad para comprobar el cambio. El PNG, el PDF, el ZIP y el mensaje se actualizan al generarlos de nuevo. La publicación en producción requiere autorización y respaldo previo.

## Validar la incorporación de ventas en vivo (Mejora 02)

1. En Supabase local o en un proyecto de pruebas dedicado, aplica la [migración 22](supabase/migrations/20261129000100_incorporacion_ventas_sorteo.sql) después de la 21. Inicia el frontend con las variables del proyecto de pruebas.
2. Prepara dos rifas con ventas en vivo habilitadas y al menos dos premios en cada una. Configura el primero para tres extracciones. Selecciona **Incorporación inmediata** en una y conserva **A partir del siguiente premio** en la otra. Recarga para comprobar que cada rifa conserva su opción. Inicia ambas y verifica que la configuración queda fijada.
3. Abre la misma rifa en dos ventanas. Deja **Sorteo** en una y registra ventas en **Números y ventas** en la otra. Antes de la primera extracción, verifica el aviso de cada venta y el conteo del premio en ambas modalidades. Usa una venta con saldo y una persona ganadora para comprobar los mensajes cuando las reglas de la rifa excluyen sus números.
4. En el premio de tres rondas, vende un número durante la animación y otros entre rondas. Recarga o cierra y vuelve a abrir la pantalla. El estado debe seguir bloqueado, con las exclusiones de las rondas previas. Revisa **Números elegibles al iniciar el premio** en el historial. Al presentar el siguiente premio, verifica que recoge las nuevas ventas elegibles. Prueba también un doble clic en **Sortear** y un inicio concurrente con una venta desde la otra ventana.
5. En el último premio, comprueba el mensaje de cierre de nuevas ventas al iniciar la primera extracción en modo inmediato o al presentarlo en modo siguiente. Usa **Cerrar cobros** y **Reabrir cobros** para comprobar que una operación existente aún admite abonos cuando corresponde. Finaliza una rifa con **Mantener reservas después del sorteo** activado y verifica el cobro y la cancelación de las reservas conservadas.

La validación de la administradora en el entorno de pruebas es requisito para fusionar a `main` o publicar en producción.

### Validar precios y ofertas en disponibilidad pública

1. En un Supabase de pruebas, aplica la [migración 23](supabase/migrations/20261129000200_precios_disponibilidad.sql) después de la 22 y abre el frontend actualizado. La Edge Function `consultar-disponibilidad` existente usa la misma RPC.
2. Habilita el enlace, los precios y los premios de una rifa de pruebas. Configura un precio de S/ 10, una oferta de 3 números por S/ 25, una tarifa en vivo de S/ 5 y dos premios, uno de tres extracciones. Comprueba ambas tarjetas en móvil y escritorio, en claro y oscuro.
3. Inicia el sorteo. Comprueba la tarifa de S/ 5 y el descuento del 50 %. El paquete desaparece y los premios pendientes se actualizan tras completar todas las rondas del premio. En la modalidad «A partir del siguiente premio», verifica que la invitación desaparezca al presentar el último premio, aunque queden números libres. Finaliza la rifa y verifica el estado y el catálogo.
## Validar reportes, rentabilidad y devoluciones

### Revisar el rediseño de Reportes

Configura `.env.local` con el Supabase de pruebas y ejecuta `npm install` y `npm run dev`. Ingresa como administradora de pruebas, abre **Reportes** en el menú y revisa las seis pestañas con una rifa activa, una cerrada y el consolidado. Selecciona un período rápido, abre una operación desde su detalle y verifica que el regreso conserva la consulta. Descarga **Reporte completo** y **Pestaña actual** y compara sus filas antes y después de activar la opción de auditoría.

La rifa activa de creación más antigua se abre primero. La opción **Todas las rifas** está disponible al final del selector. En **Resumen** revisa los cuatro importes, la tabla de modalidades, la cobranza y los números. El [informe de la mejora 05.3](docs/REPORTES_05_3.md) explica los alcances financieros y las consultas de conciliación.

Abre **Más filtros** para elegir el período, el estado o fechas personalizadas. Desde **Participantes**, comprueba el orden del historial, la fecha original de una baja y los números de una rifa con varias compras. En **Rentabilidad**, elige una rifa y alterna entre **Mis ganancias** y **Gastos e inversión**. En **Mis ganancias** abre la explicación y compara el dinero recaudado, los desembolsos y las devoluciones pendientes. En **Gastos e inversión** registra un premio con costo, otro donado a cero y deja uno pendiente. Comprueba que el resultado continúa provisional hasta completar los datos. [Ver la guía de validación de Rentabilidad](#validar-el-rediseño-de-rentabilidad).

Para repetir la verificación con Supabase simulado en Edge desde PowerShell, ejecuta `$env:CANAL_NAVEGADOR = 'msedge'` y `npm run test:interfaz -- pruebas/interfaz/reportes.spec.ts`. La prueba inicia su propio servidor local y cubre los dos temas. El [registro de la etapa 07](docs/REDISENIO_UI_UX.md#etapa-07--reportes-e-inteligencia-comercial) reúne las fuentes, el diagnóstico y las comprobaciones.

1. Usa un Supabase local o un proyecto dedicado de pruebas. Si parte de la versión 23, conserva una copia y aplica las migraciones 24 y 25 completas, en orden. Configura `.env.local` con la URL y la clave pública del entorno de pruebas.
2. Ejecuta `npm install` y `npm run dev`. Ingresa con una administradora del entorno de pruebas. Abre **Reportes**, debajo de **Participantes**. Revisa una rifa activa, una finalizada y el consolidado. Prueba un pago justo antes de medianoche de Perú y un segundo pago al día siguiente.
3. En **Premios**, guarda un costo vacío, uno de cero y uno positivo en un premio sorpresa. En una rifa finalizada, guarda su costo desde el mismo editor. Comprueba que las consultas públicas y las descargas del boleto conservan sus datos habituales. En **Reportes → Rentabilidad**, registra un gasto, edítalo con motivo, anúlalo y abre su historial.
4. En **Números y ventas**, anula una venta con pagos de prueba o cancela una reserva conservada con abonos. Elige una devolución completa, parcial o sin devolución. Si queda pendiente, abre su detalle o **Reportes → Pagos y abonos** y registra desembolsos de prueba en partes. Prueba que el sistema rechaza un exceso y que conserva el pago original.
5. En **Exportar Excel**, descarga una hoja, una combinación y las seis hojas. Comprueba los encabezados, fechas de Perú, montos en soles, ceros iniciales y coincidencia con el balance. El resumen incluye movimientos del período, costos, gastos y advertencias. El historial de pagos contiene solo movimientos efectivos. Los compromisos se muestran en el resumen y en **Cancelaciones y anulaciones**.
6. Ejecuta `npm test`, `npm run lint`, `npm run build` y `npm run test:interfaz`. Para usar Edge instalado en Windows, configura `$env:CANAL_NAVEGADOR='msedge'` antes de la prueba de interfaz.

Publica primero el backend y después el frontend, una vez validado el recorrido en pruebas, con respaldo y autorización explícita para producción. La firma anterior de cancelación conserva su comportamiento para clientes previos. La interfaz nueva usa el acuerdo explícito. Una devolución registra una salida manual que la administradora ya efectuó. Si un desembolso registrado requiere corrección, el historial debe conservarse y la corrección queda sujeta a un procedimiento autorizado.

## Validar rendimiento y proyección comercial

1. Aplica la [migración 26](supabase/migrations/20261130000300_rendimiento_comercial.sql) después de la 25 en el entorno de pruebas. Inicia el frontend con la configuración de ese entorno e ingresa como propietaria de una rifa.
2. Crea una rifa de 100 números a S/ 10 y registra 80 números vendidos a esa tarifa. Configura una oferta de 3 por S/ 25, vende 3 paquetes y paga las operaciones. Configura ventas en vivo a S/ 5 con incorporación inmediata y un premio con costo S/ 350. Durante el sorteo vende 10 números a S/ 5, cobra y finaliza. En **Reportes → Resumen** verifica 99 números vendidos, S/ 925 vendidos y cobrados, y S/ 575 de ganancia actual. En la hoja **Resumen financiero** del Excel verifica S/ 1,000 de referencia, S/ 65 de descuentos conocidos, S/ 9.34 de precio promedio, S/ 10 de valor sin vender, S/ 75 de diferencia y un margen del 62.16 %.
3. Revisa las referencias comerciales en la hoja **Resumen financiero** de Excel. La recuperación de la inversión está integrada en **Mis ganancias**.
4. En **Ventas y reservas** consulta una compra mixta de cuatro números por S/ 35. Revisa su cotización y el detalle por número. Cambia o desactiva la oferta y verifica que la compra conserve su tarifa histórica. Prueba un ajuste parcial y una reventa para revisar el historial de los números retirados. En **Participantes** abre el listado de operaciones y contrasta los cobros con sus abonos.
5. Compara el acumulado actual y las altas del período usando el filtro de fechas. Abre una operación heredada sin modalidad verificable. Descarga las seis hojas y luego una selección de tres. Verifica que **Resumen financiero**, **Participantes** y **Ventas y reservas** reflejen los importes de la interfaz. En la última hoja, revisa que las dos tablas representan las mismas operaciones y que el número 007 conserva los ceros iniciales. Repite en claro y oscuro, móvil y escritorio. Comprueba con otra administradora la separación de datos.

## Vista previa del centro de participantes

1. Usa `feature/redisenio-ui-ux` y un proyecto Supabase de pruebas con una administradora y datos ficticios. Aplica sus migraciones en orden, incluida [`20261203000100_recordatorios_pago.sql`](supabase/migrations/20261203000100_recordatorios_pago.sql).
2. Configura `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` del proyecto de pruebas en el entorno local y ejecuta `npm run dev`. Cuando se autorice una vista previa alojada, habilita `feature/redisenio-ui-ux` como rama de vista previa en Cloudflare Pages o como despliegue de rama en Netlify. Asigna las variables de ese proyecto y su `VITE_PUBLIC_BASE_URL` al contexto de pruebas. Verifica que la revisión servida corresponda al commit seleccionado, configura Auth y autoriza ese origen exacto en las Edge Functions del proyecto de pruebas antes de abrir boletos.
3. Abre **Participantes**. Busca a una persona, revisa su perfil y navega a una operación. Desde **Cobros pendientes**, prepara un mensaje para un teléfono de prueba, ábrelo en WhatsApp y confirma su envío solo si lo realizaste. Recarga y abre el mensaje en **Recordatorios**. Abona o liquida la reserva desde la operación y verifica el saldo actualizado y el historial conservado. Prueba con una segunda administradora para verificar el aislamiento.
4. Para recorrer los escenarios locales con datos ficticios, ejecuta `npm test` y `npm run test:interfaz -- participantes.spec.ts`. En Windows con Edge instalado, selecciona el canal con `$env:CANAL_NAVEGADOR = "msedge"` antes del recorrido.


## Validar el rediseño de Rentabilidad

Inicia `npm run dev` con un Supabase de pruebas y abre **Reportes → Rentabilidad** como propietaria de las rifas.

1. Elige una rifa activa con abonos y una devolución pendiente. Comprueba que la estimación resta los costos registrados y el importe pendiente de devolver al dinero recaudado, que ya es neto de devoluciones realizadas. Abre el desglose para cotejar cada importe con el Excel.
2. Registra, edita y anula un gasto de prueba. Abre su historial y comprueba que los cambios figuran con sus fechas. Registra un premio donado con costo cero y comprueba que Premios muestra el mismo dato.
3. Compara una rifa finalizada con reservas o saldos pendientes y otra regularizada. Registra un gasto posterior al sorteo en la rifa de prueba y verifica que el resultado se actualiza. Comprueba los dos temas y el uso con teclado en escritorio y celular.

Para conciliar los importes de Gran Rifa Navideña, usa la misma rifa y la misma fecha final en la interfaz y en Excel. El dinero recaudado suma pagos confirmados y resta desembolsos realizados. Pendiente de cobrar suma los saldos de ventas y reservas vigentes. Pendiente de devolver incluye compromisos vigentes con sus desembolsos ya deducidos. El inventario disponible para nuevas ventas proviene de la fuente comercial a la fecha de consulta. La cifra registrada de inversión puede ser cero con premios aún sin costo. En ese caso se muestra la advertencia y se omite el porcentaje recuperado. La conciliación de los importes de las capturas requiere acceso autenticado a los datos reales.
