# LibreCoding — ampliación educativa e IDE

## Catálogo

540 lecciones: 204 originales y 336 nuevas. Los IDs originales permanecen
iguales para conservar enlaces, XP y progreso. Los IDs nuevos tienen la forma
curso-v2-NN. No se restringen cursos por edad: la interfaz recomienda niveles,
pero todos están disponibles desde los 9 años. Los 27 cursos incluyen 20
lenguajes/herramientas anteriores y siete áreas nuevas. El objetivo futuro de
1.000 lecciones todavía no está cumplido.

Las 336 lecciones nuevas tienen un objetivo, una explicación, código o
pseudocódigo, reto y pista. Algunos ejemplos son fragmentos pensados para
integrarse en un programa completo, no archivos ejecutables por sí solos.
Veinte ejercicios JS tienen comprobaciones de resultado con varios casos.
El progreso es de autoaprendizaje local, no una certificación validada por un
servidor.

Para añadir contenido, agrega una fila de cinco campos a
`assets/js/curriculum-v2.js`. Conserva el orden de las filas publicadas, porque
sus números forman parte de los IDs. Las pruebas controlan la integridad del
catálogo.

## IDE

- Datos locales mediante `LC.store`, bajo la clave `lc.ide.projects.v1`.
- Hasta 50 proyectos, 200 archivos de texto UTF-8 por proyecto, 300 KB por
  archivo y 2 MB de contenidos por proyecto. La cuota real de localStorage
  puede ser menor; el IDE muestra cuando el guardado falla.
- ZIP estándar sin compresión al exportar y lectura de ZIP almacenado o
  deflate cuando el navegador admite DecompressionStream. No se importan
  archivos binarios, rutas absolutas, rutas ascendentes ni ZIP cifrados.
- La copia JSON incluye pestañas, archivo activo y referencia a lección.
- La consola dispone de comandos de archivos locales, no de procesos reales.
- JavaScript de consola ejecuta un archivo, con consola y async/await. Los
  módulos ES, compilación de TypeScript y depurador paso a paso quedan
  pendientes. No se ejecuta automáticamente código importado.
- La vista web integra enlaces CSS y scripts clásicos locales relativos en el
  documento de preview. Es una reconstrucción del marcado para la vista
  previa, no un servidor HTTP virtual. No resuelve navegación entre páginas,
  módulos ES ni imágenes de archivos binarios.
- Python es opcional y descarga Pyodide 0.27.7 desde jsDelivr. Es una sesión
  efímera de ejecución con los archivos de texto copiados al sistema virtual
  de Pyodide. Los cambios hechos por el programa no se guardan al terminar.
  No instala paquetes adicionales automáticamente. Puede fallar sin conexión,
  con bloqueos del CDN o en teléfonos con poca memoria.

## Aislamiento y privacidad

La ejecución de consola JS usa un worker creado por un iframe con sandbox
sin allow-same-origin; la CSP del frame prohíbe conexiones de red para el
modo JS. El tiempo máximo de ejecución es 5 s para JS y 90 s para Python
(incluida la descarga). El botón Detener destruye el frame. El runtime Python
permite conexiones exclusivamente al CDN de descarga, lo que no equivale a
aislamiento de red total.

La vista HTML se analiza en un template inerte y se reconstruye dentro de
un iframe sin acceso a la aplicación padre. La CSP limita subrecursos,
conexiones y formularios; no garantiza impedir todas las formas de
navegación iniciada por el código, y un bucle síncrono de JS en la vista puede
bloquear el navegador. No se debe ejecutar contenido desconocido o sin
revisar, particularmente en equipos compartidos.

No se introducen servicios de seguimiento. Las funciones de cuenta y
comunidad existentes no se alteran. No se envía código ni progreso a un nuevo
servidor. Si un estudiante necesita respaldo, debe exportar una copia.

## Pruebas

```sh
node --test tests/education-ide.test.cjs
python -m http.server 8765
# En otra terminal:
python -m pip install playwright
python -m playwright install chromium
python tests/ide-browser.py
```

Las pruebas Node comprueban catálogo, IDs, formato ZIP, límites de rutas,
selección de runtimes, fuente del worker, ejecución de pruebas y timeout.
La prueba de navegador verifica interacciones del IDE, progreso, importación,
vista previa, bloqueo de red del worker y diseño móvil. El entorno de edición
no tenía el binario de Chromium; la ejecución de esta última prueba depende
de CI o una instalación local de Playwright. Python real también requiere
verificación en navegador con acceso al CDN.

## Siguiente fase

460 lecciones adicionales hacia 1.000; más ejercicios evaluables; editor
visual por bloques; autocompletado semántico, depuración y compiladores
aislados para más lenguajes; integración Memer y coedición con moderación.
