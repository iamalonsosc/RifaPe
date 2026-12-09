# Etapa 1 del motor de sorteos

## Causa y reproducción

En la base `88f94fa`, al resolver la extracción el cliente solicitaba una nueva versión del historial. El efecto establecía `listo=false` y el render reemplazaba el escenario del premio, incluido el lienzo, por «Cargando premio…». En Edge local, con la respuesta de `vw_historial_ganadores` retenida, Playwright encontró el canvas ausente durante la espera. Al llegar los resultados se montaba otro lienzo. La prueba de regresión retiene esa misma lectura y comprueba la identidad del lienzo y la presencia de píxeles pintados hasta el ganador.

El efecto de dibujo también reiniciaba las posiciones al cambiar el arreglo de candidatos o el indicador de mezcla. La limpieza cancelaba el RAF anterior y el diagnóstico no encontró un segundo ciclo sostenido. La desaparición del lienzo venía de la rama condicional, sin un cambio de `key` del premio. El contenedor de la rifa está identificado por su ID. Las extracciones oficiales se sincronizan con consultas de historial y un sondeo de candidatos cada 1,8 segundos. El módulo no usa una suscripción Realtime para esa sincronización.

## Cambios

- `src/sorteo.tsx` conserva la esfera y el resultado visible durante la actualización del historial. Bloquea nuevas extracciones hasta contar con datos consistentes, conserva el identificador de reintento y limpia las esperas al salir del módulo. La RPC oficial continúa determinando y guardando el resultado.
- `src/motor-tombola.ts`, `src/tombola.tsx` y `src/estilo.css` conservan Canvas 2D, adecuado para dibujar pelotas numeradas con rebote simple. Las pelotas conservan su posición por número y el motor reutiliza un atlas con los gráficos y etiquetas. Un único RAF limita el repintado a 60 FPS o 30 FPS en baja, y se detiene en reposo, al ocultar la pestaña y al desmontar. El tamaño interno se adapta al lienzo y al DPR, con un máximo de 1024 por lado. La calidad automática baja por pasos si el intervalo medio de cuadros supera 22 ms durante una ventana de observación.
- `src/laboratorio-sorteo.tsx`, `src/laboratorio-sorteo.css`, `src/main.tsx` y `src/panel.tsx` incorporan la ruta bajo el perfil administrativo existente. El laboratorio comparte la esfera y ensaya ambas reglas con datos en memoria. El panel toma lecturas una vez por segundo. La memoria, cuando está disponible, corresponde al heap JS de la página.
- `pruebas/interfaz/incorporacion-sorteo.spec.ts` comprueba la transición oficial con una lectura demorada. `pruebas/interfaz/laboratorio-sorteo.spec.ts` cubre acceso, navegación, cantidades, reglas y controles.

## Rendimiento y pruebas

Se midió la mezcla aislada de 150 pelotas en Edge 158 headless en Windows, con una ventana de 1280 × 720 y DPR 1. Se alternaron ambas versiones en dos muestras de cuatro segundos por versión, tras medio segundo de calentamiento.

| Medición | Base `88f94fa` | Motor final |
|---|---:|---:|
| Repintados por segundo | 180 | 60 |
| Intervalo p95 entre repintados | 5,6–5,7 ms | 16,8 ms |
| Trabajo JS por callback de dibujo | 0,264–0,321 ms | 0,163–0,175 ms |
| Tiempo de tareas del renderer por segundo | 96,4–115,4 ms | 32,2–36,4 ms |
| Heap JS de la página al final de la muestra | 4,0–4,8 MiB | 4,3–4,4 MiB |
| Lienzo interno | 800 × 800 | 340 × 340 |

La cadencia bajó al límite de repintado y el tiempo de tareas del renderer cayó alrededor de un 68 % en estas muestras. Las lecturas de heap variaron entre muestras y no permiten concluir una reducción de memoria. El tiempo de tareas y el heap de la página excluyen la carga total del proceso y los recursos de GPU. En una prueba del laboratorio con 150 pelotas y calidad baja se observaron 29,6 FPS promedio.

`npm test` aprobó 52 comprobaciones con PostgreSQL temporal y CORS. Incluyó 25 premios oficiales, mil números elegibles, repetición por número o persona, concurrencia y ventas durante el sorteo. `npm run build` completó. El lint del proyecto pasó con `npm run lint -- --ignore-pattern 'output/**'`. El comando sin ese filtro detectó configuraciones TypeScript de otros worktrees anidados en `output`.

La primera corrida completa de Playwright pasó 70 de 75 pruebas. La corrida posterior pasó las 31 pruebas seleccionadas en Edge local con Supabase simulado, incluidas las cinco que habían fallado. Cubrió ambas modalidades de incorporación oficial, historial demorado, boletos y reservas después del sorteo. En el laboratorio comprobó las siete cantidades, 25 premios con cada regla, doble clic, reinicio durante la extracción, pantalla completa, redimensión, pausa y vuelta por visibilidad, y ausencia de llamadas de datos a Supabase. La señal de visibilidad se simuló de forma explícita además de alternar pestañas en Edge headless.

## Ejecutar y revertir

El [README](../README.md#probar-el-laboratorio-de-sorteos) explica el acceso local y la prueba interactiva con Auth simulado. La rama `feature/optimizacion-motor-sorteo` parte de `88f94fa`. Para volver a la experiencia anterior en local, abre el commit base en otro checkout o guarda el trabajo de la rama y cambia a la rama anterior. Si la etapa se integra más adelante, revierte su commit o el merge según la estrategia de integración y vuelve a generar el frontend. La reversión consiste en cambios del cliente y de sus pruebas.
