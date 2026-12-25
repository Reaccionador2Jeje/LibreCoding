# LibreCoding — 1.000 lecciones e IDE web

## Catálogo

1.000 unidades de aprendizaje en español, repartidas en 27 cursos: las 204
originales, 336 de la segunda edición y 460 de la tercera. Las últimas se
organizan en 115 módulos temáticos, con cuatro actividades diferenciadas:
comprender, predecir, depurar y construir. Todas conservan sus objetivos,
ejemplos, pistas y criterios de aceptación. El catálogo permite filtrar por
tipo de actividad y nivel sin restringir contenido a una edad concreta. Está
pensado para estudiantes desde los 9 años y adultos.

Los 540 IDs anteriores se conservan, junto con el formato de progreso local.
Los nuevos IDs `curso-v3-NN-read/trace/fix/build` son estables: no reordenes
filas publicadas en `assets/js/curriculum-v3.js`. Algunos fragmentos son
pseudocódigo o requieren integrarse en un proyecto completo. Las actividades
de depuración incluyen fallos intencionados. Las 20 lecciones con pruebas
automáticas siguen disponibles; las demás usan criterios de autoevaluación.
El progreso no representa una certificación.

## IDE

- Múltiples proyectos locales, árbol de archivos, pestañas, resaltado,
  numeración de líneas, búsqueda, reemplazo, autoindentación y sugerencias
  léxicas con Ctrl+Espacio; no es un servidor LSP semántico.
- Hasta 50 proyectos, 200 archivos UTF-8 por proyecto, 300 KB por archivo y
  2 MB por proyecto, sujetos a la cuota de almacenamiento del navegador.
- Importación/exportación ZIP, copia JSON y migración de borradores del editor
  clásico. No ejecuta automáticamente archivos importados.
- JavaScript de consola sin red, vista HTML/CSS/JS clásico en iframe separado.
  Los módulos de la vista web, navegación entre archivos y binarios todavía
  no tienen un servidor virtual.
- Python con Pyodide 0.27.7, SQLite con sql.js 1.13.0, TypeScript y módulos ES
  locales con esbuild-wasm 0.25.5. Se descargan de jsDelivr con autorización
  explícita; TypeScript transpila sin comprobar todos los tipos. No se
  descargan paquetes npm ni dependencias remotas de proyectos.
- Depurador JS con Acorn 8.14.1: pausa antes de sentencias de nivel superior,
  inspección de variables, puntos de parada y paso/continuación. No entra
  dentro de funciones o bucles ni sustituye un depurador de motor completo.
- Editor visual propio por bloques con variables, condiciones, repeticiones,
  dibujo, ejecución por pasos y generación exportable de JavaScript y HTML.
- Terminal de archivos local y entrada estándar; no es una shell del sistema.
- Los archivos y bases en memoria de los runtimes externos son efímeros.

## Compilador Docker local (opcional)

El sitio estático no ejecuta compiladores nativos por sí solo. En Linux con
Docker instalado y acceso autorizado al daemon, desde el repositorio:

```sh
docker pull gcc:14
python3 tools/runner/server.py
```

Abre http://127.0.0.1:8766/editor.html, importa tu ZIP y selecciona el archivo
C o C++. El ejecutor usa imágenes preinstaladas y no las descarga
automáticamente. Los demás lenguajes del registro se habilitan preparando
sus imágenes: Rust `rust:1.85-slim`, Go `golang:1.24`, Java
`eclipse-temurin:21-jdk`, Ruby `ruby:3.3-slim`, PHP `php:8.3-cli`, Bash
`bash:5.2`, Swift `swift:6.0`, C# `mcr.microsoft.com/dotnet/sdk:9.0`.
Assembly y Kotlin tienen Dockerfiles independientes:

```sh
docker build -t librecoding/assembly:local -f tools/runner/Dockerfile.assembly tools/runner
docker build -t librecoding/kotlin:local -f tools/runner/Dockerfile.kotlin tools/runner
```

Kotlin requiere proporcionar el mecanismo de descarga indicado en el
Dockerfile y conexión al construir. Assembly usa NASM x86-64. Java espera
una clase principal sin package con el nombre del archivo. Son compiladores
de ejercicios sin dependencias de terceros; no son un entorno de paquetes
completo. C/C++ tienen pruebas de integración con Docker; las demás imágenes
necesitan verificación en sus plataformas correspondientes. La edición y la
ejecución local se guardan en orígenes distintos.

El servidor escucha únicamente en 127.0.0.1, exige token de sesión y origen
local, no acepta CORS y limita trabajo concurrente, duración, salida, RAM, CPU
y procesos. Ejecuta como usuario no root en Docker, sin red, con capacidades
eliminadas y solo los archivos de proyecto montados de solo lectura.
**No publiques este servidor en Internet ni lo uses para código arbitrario
de usuarios no confiables.** Las restricciones no son una garantía absoluta
frente a fallos del daemon, contenedores o kernel.

## Tutor Memer

El panel Memer usa la API compatible con chat de Memer Core en
`/v1/chat/completions`. Configura una instancia HTTPS confiable o HTTP local,
que permita el origen del IDE mediante CORS, y si es necesario un modelo y
una clave. No se guarda la clave; el texto del archivo solo se incluye si
se marca esa opción y se confirma el envío. No se debe enviar información
personal, tokens o contraseñas. No se incorpora un modelo local de IA al
sitio estático; las respuestas dependen del servidor elegido. La prueba del
contrato utiliza un proveedor simulado explícitamente identificado.

## Aislamiento y privacidad

Los workers se crean dentro de iframes con origen opaco. El modo JS normal
bloquea conexiones; Python, SQL, TypeScript, módulos y depurador permiten
jsDelivr para cargar el runtime. No equivale a aislamiento de red total.
JS tiene un límite de 5 segundos y los runtimes opcionales 90 segundos
(incluida descarga); el depurador tiene 5 segundos entre pausas. La vista
HTML limita subrecursos, conexiones y formularios, pero puede bloquear el
navegador con un bucle sincrónico o iniciar navegación. Ejecuta solo código
revisado. No se añaden rastreadores; el progreso y los proyectos permanecen
locales, salvo el envío explícito a Memer o al servidor local. No se modifican
cuentas ni la comunidad y no se añade coedición compartida en esta versión.

## Pruebas

```sh
node --test tests/education-ide.test.cjs
python3 tests/native-runner-test.py
# En otra terminal, inicia un servidor estático:
python3 -m http.server 8765 --bind 127.0.0.1
# Con Playwright Chromium instalado:
python3 tests/ide-browser.py
python3 tests/ide-runtimes.py
# Docker y gcc:14 disponible:
LC_TEST_DOCKER=1 python3 tests/native-runner-test.py
```

El workflow valida el catálogo, ejecución JS, ZIP, bloques, interacción y
diseño móvil, runtimes CDN y contrato Memer, las defensas del servidor local
y C/C++ real con Docker. La conexión al CDN es necesaria para las pruebas
de runtimes opcionales. Una prueba de contrato no acredita la disponibilidad
ni la calidad de un modelo Memer real.
