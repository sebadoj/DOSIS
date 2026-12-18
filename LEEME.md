# MIDOSIS (app instalable)

Guía de dosis de insulina (NPH y RAPI). Funciona sin internet una vez instalada.

## Qué hay en la carpeta
- `index.html`: la app
- `manifest.webmanifest`: nombre, íconos y colores de la app instalada
- `sw.js`: guarda la app en el celular para que abra sin conexión
- `icons/` y `fonts/`: íconos y tipografías incluidas
- `vendor/`: Firebase (para los avisos al celular), incluido para que funcione sin depender de otros sitios

## Cómo ponerla en internet (una sola vez)
Una app instalable necesita estar en una dirección https. Opciones gratis:
1. **Netlify Drop**: entrá a app.netlify.com/drop y arrastrá la carpeta `midosis-pwa` entera. Te da un link.
2. **GitHub Pages**: subí la carpeta a un repositorio y activá Pages en Settings > Pages.
3. **Cloudflare Pages**: creá un proyecto y subí la carpeta.

Abrir `index.html` directo desde el celular o la compu como archivo **no** permite instalarla.

## Cómo instalarla en el celular
- **Android (Chrome)**: abrí el link, tocá Personalizar > Instalar MIDOSIS (o menú de tres puntos > Instalar app).
- **iPhone (Safari)**: abrí el link, tocá Compartir > Agregar a pantalla de inicio.

## Para actualizarla
Cambiá los archivos en el hosting y subí el número en `sw.js` (`VERSION = 'midosis-v27'`). La app se actualiza sola al abrirla con internet.

## Datos
Los ajustes, las dosis fijas, los rangos de corrección y los "Listo" del día se guardan solo en el navegador de cada celular. No se comparten entre dispositivos.

## Novedades de la versión 27 (20261217)
- **El día va del primer registro al último.** Lo que se anota pasada la medianoche (la NPH, la colación, una HIPO) queda en el día que está
  terminando, con una etiqueta "madrugada del…". El día nuevo empieza a las 5:00, o con el Desayuno si es antes. La fecha y la hora de cada
  registro no se tocan: las cuentas de horas (2 h de la última RAPI, segunda dosis) siguen igual. En la planilla hay una columna nueva, **Día**.
  De paso: si a las 00:30 se quiere repetir la NPH de las 23:00, ahora avisa "doble dosis" (antes el día se había reiniciado y no avisaba).
- **Aviso de las 23:45** si falta la NPH de la noche o la colación (cualquier colación desde las 21:00). Se apaga en SENSOR → Alarmas.
- **No se mandan más mails.**
- **Un solo motor en la app de Android**: el guardián es el único que habla con la planilla. La glucosa está al abrir y los registros salen
  aunque se cierre MIDOSIS. En el navegador todo sigue como antes.
- **Hay que actualizar `Codigo.gs` y `Sensor.gs`** (versión 27). Ninguna dosis ni regla de cálculo cambió.

## Novedades de la versión 26 (20261217)
- **Se registra lo que de verdad te aplicás.** MIDOSIS recomienda con las mismas reglas de siempre; antes de confirmar, **Cambiar unidades u hora**
  deja poner otra cantidad de RAPI o NPH. Avisa la diferencia, y en el registro y en el aviso a la familia queda cuánto había recomendado.
  También en la segunda dosis por grasa (la segunda no cambia sola si cambiás la primera).
- **Hora de hace un rato** (hasta 2 horas) en la misma pantalla: la espera para comer y la segunda dosis cuentan desde esa hora.
- **Cargar uno que faltó** (DOSIS y REGISTRO): cualquier registro de los últimos 30 días, con su día y su hora. Toma la lectura del sensor de
  esa hora, no calcula dosis y avisa si ya estaba cargado. Queda marcado "Cargado después". Una HIPO de antes no arranca ni corta ninguna cuenta.
- **Corregir**: un solo casillero para la RAPI aplicada, y se puede cambiar también el día. La familia puede corregir, como antes.
- **Hay que actualizar `Codigo.gs` y `Sensor.gs`** (versión 26). Con el script anterior, los registros sin glicemia esperan en el celular.

## Novedades de la versión 25 (20261216)
- **Un comando de voz para cada registro.** El micrófono muestra Comida, Colación, Corrección, Capilar, HIPO, NPH, Segunda dosis,
  Deporte y Humor, cada uno con un ejemplo. Se puede tocar uno y hablar, o decirlo directo.
- Los comandos cortos y claros ("fútbol fuerte una hora", "estoy cansado", "hipo 62", "lectura capilar 132") se entienden en el celular:
  andan **sin internet** y no gastan del asistente. El resto lo sigue viendo el asistente, que pregunta si tiene dudas.
- Todo se confirma antes de guardar. "HIPO" sin número abre directo la pantalla de HIPO.
- **Modo app**: MIDOSIS puede correr adentro de la app de Android (repo MIDOSIS-APP), con alarmas aunque el teléfono esté bloqueado.
  En el navegador sigue funcionando igual que antes.
- Una HIPO **anulada** ya no sigue contando los 15 minutos en los celulares de la familia.
- **Hay que actualizar `Codigo.gs` y `Sensor.gs`** (versión 25). Ninguna dosis ni regla cambió.

## Novedades de la versión 24 (20261215)
- **La glucosa del sensor queda siempre arriba**, antes de las pestañas, con el botón **LEER AHORA**. Al bajar por la pantalla queda
  en una tira, y adentro de un registro se achica a un renglón. Arriba quedan solo el logo y MIDOSIS; si algo no llega a la planilla, aparece un aviso.
- **Micrófono flotante** abajo a la derecha para DECIR O ESCRIBIR (celular de Juane). Se quitó el botón de DOSIS.
- **SENSOR**: el gráfico muestra comidas, RAPI, NPH, capilares, deporte y humor; cada cosa se prende y se apaga. Suma el tiempo en
  baja, en rango y en alta, y la lista de registros. Después, las alarmas; al final, la recepción de datos.
- **HUMOR** y **DEPORTE** en DOSIS → Otros registros, con caritas. Quedan en la planilla y en REGISTRO, se pueden corregir y anular.
  No mandan mail ni aviso, y **no cambian ninguna dosis**.
- **DATOS** lee la hoja GLUCOSA y guarda las lecturas en el celular: la segunda vez pide solo lo nuevo. Ya no hace falta subir archivos a
  Drive. **Traer el historial de antes** (una sola vez) pasa a la planilla el último archivo que había en DATOS_GLUCOSA.
- **Hay que actualizar `Codigo.gs` y `Sensor.gs`** (versión 24).

## Novedades de la versión 23 (20261215)
- **SENSOR es la pestaña principal**: la glucosa del FreeStyle en grande, con la flecha, la hora y cuántos minutos tiene; gráfico de
  3, 6, 12 y 24 horas (los huecos se ven como huecos), promedio, % en rango, mínima y máxima.
- **La glicemia entra sola en los registros** (comida, corrección, colación, primera ingesta de HIPO, segunda dosis y asistente) si la
  lectura tiene **hasta 10 minutos**. Se ve que es del sensor, se puede cambiar por la del dedo, y la dosis se confirma como siempre.
  Si es más vieja, si no hay señal o si el sensor marca LO/HI, queda vacía y pide el dedo.
- **Lectura capilar** nunca se completa con el sensor. Al volver a medir una HIPO (a los 15 minutos) se pide el dedo y el sensor queda como opción.
- **Alarmas por celular** (Juane, Mamá y Papá, cada uno las suyas): baja (70 a 100, siempre prendida), alta (150 a 400), bajando rápido,
  subiendo rápido y sin datos (15 a 120 min). Con la app cerrada llegan como notificación; hay que tener los avisos activados.
- **Menos de 70 en el celular de Juane**: suena y ofrece *Empezar HIPO ahora* o *Medir con el dedo primero*.
- **Recepción de datos** (en SENSOR): estado, última consulta, errores, *Leer ahora*, encender y apagar.
- **REGISTRO** marca "sensor" cuando la glicemia la puso el sensor; la planilla tiene la columna **Origen glicemia**.
- **DATOS** suma solo las lecturas de la hoja GLUCOSA al archivo de Drive. Las glicemias del sensor no se dibujan como capilares.
- Las cuentas regresivas (a comer, HIPO, segunda dosis) se ven en todas las pestañas.
- **Hay que actualizar el script** (`Codigo.gs` versión 23) **y agregar `Sensor.gs`**.

Las alarmas de la app de Abbott tienen que quedar prendidas: las de MIDOSIS dependen de internet y pueden llegar más tarde.

## Novedades de la versión 22 (20261204)
- **Las fotos se ven siempre, en todos los celulares.** En la v21 la miniatura que mandaba la app era demasiado grande para la
  planilla y se perdía (por eso el celular de Juane no veía las fotos). Ahora va una miniatura chica (240 px) que siempre entra,
  y las fotos de antes se completan solas: la planilla usa la miniatura chica de Drive y el celular de Juane manda la que falte.
- **La foto grande se ve dentro de la app**: al abrir un registro aparece la foto grande (la de Drive, pedida a la planilla), sin
  tener que ir a Drive. Tocándola se ve a pantalla completa.
- **REGISTRO en renglones**, como los alimentos de COMIDAS (miniatura o ícono a la izquierda):
  1. hora · tipo (Desayuno, Cena, HIPO, Pre dormir…) · 2. glicemia · 3. carbohidratos (en la HIPO, lo que comió) ·
  4. dosis inyectadas (RAPI y NPH; la NPH solo si se puso). Al abrir: qué comió, cómo se calculó la RAPI, la foto grande,
  las correcciones y Corregir.
- **Íconos**: los mismos de la pestaña DOSIS (sol naciente, sol, café, cubiertos, luna, manzana, gota, alerta).
- **Hay que actualizar el script de la planilla** (versión 22).

## Novedades de la versión 21 (20261204)
- REGISTRO: la **foto real de la comida** se ve en miniatura a la izquierda **en todos los celulares** (también en los de Mamá y Papá).
  La app manda una miniatura chica junto con la foto y la planilla la guarda en la hoja nueva **"REGISTRO fotos"**. Para las fotos de
  antes, la planilla usa la miniatura que arma Drive.
- Sin foto, cada registro muestra su ícono con el color de su comida: **Desayuno** vaso y tostada · **Almuerzo y Cena** plato con comida ·
  **Merienda** postre y fruta · **Colación** banana y barrita de cereal · **Pre dormir, Lectura capilar, Hipoglicemia y Corrección** el
  mismo ícono que tienen en DOSIS.
- **Hay que actualizar el script de la planilla** (versión 21).

## Novedades de la versión 20 (20261204)
- REGISTRO: la **miniatura de la foto va a la izquierda** de cada registro, igual que en COMIDAS. Los registros sin foto muestran el
  cuadradito con un ícono (cámara en comidas y colaciones, gota en lecturas e HIPO), como los alimentos sin foto.
- En los celulares de la familia, el cuadradito de los registros con foto se ve resaltado (la foto está en Drive: "Ver foto del plato" al abrir).

## Novedades de la versión 19 (20261204)
- **REGISTRO más limpio**: cada fila muestra solo lo básico (hora, comida, glicemia con flecha, CH y dosis) y, si tiene foto, una
  **miniatura** con el mismo diseño que las fotos de COMIDAS.
- **Tocando la fila** (o la miniatura) se abre el resto: "Comió…", el detalle, **la foto grande**, las correcciones y el botón Corregir.
  Tocando de nuevo se cierra; queda abierta aunque la lista se actualice. Tocar la foto grande la abre en pantalla completa.
- En los celulares de la familia la miniatura muestra el ícono de cámara (la foto está en Drive) y al abrir aparece "Ver foto del plato".
- Solo cambia la app: el script de la planilla sigue siendo el de la versión 17.

## Novedades de la versión 18 (20261204)
- **Foto de la porción al terminar la espera para comer**: cuando pasan los 15 minutos suena la alarma de A COMER y pide
  **"Sacale una foto a tu porción"** (Sacar foto o Galería). Al tocar, se apaga la alarma; la foto queda en el registro de esa
  comida, se sube al Drive de la familia y se pega en la fila de la planilla (igual que la foto del plato). "Ahora no" sigue sin foto.
- Si ya se había sacado la foto del plato antes de calcular, la muestra y no pide otra.
- Solo cambia la app: el script de la planilla sigue siendo el de la versión 17.

## Novedades de la versión 17 (20261203)
- **Asistente por texto y voz**: en DOSIS, **DECIR O ESCRIBIR**. Juane habla (micrófono de Chrome en Android) o escribe lo que quiere registrar.
  El asistente entiende comidas (con alimentos de COMIDAS y menús), colaciones, correcciones, lecturas capilares, HIPO, NPH de la noche,
  segunda dosis por grasa y las unidades de RAPI que diga. **Si algo genera duda, pregunta** (si se habló, la pregunta también se escucha).
- Muestra **lo que entendió** (glicemia grande, alimentos con sus g de CH y total) y recién ahí sigue a la pantalla de siempre, que **calcula con
  las reglas de MIDOSIS**. Comidas y correcciones pasan por el cartel de tendencia y el resultado con "Ya me inyecté"; colación y lectura se
  registran al confirmar la tarjeta; HIPO arranca el protocolo. "Cargar a mano" abre la pantalla completa sin seguir sola.
- Si Juane dice unas unidades de RAPI distintas a las de la regla, el resultado muestra las dos y se registra lo que calcula MIDOSIS.
- Alimento que no está en la tabla: pregunta los g de CH de la porción y lo guarda en COMIDAS (como "Otro alimento").
- Necesita internet y la clave de la API en la planilla (ver `registro-familiar/INSTRUCCIONES.md`, sección 9). Sin eso, todo sigue igual a mano.

## Novedades de la versión 16 (20261202)
- **Lectura capilar:** en *Otros registros* hay **Lectura capilar** para anotar una medición suelta (con tendencia). Si es **menor a 70 mg/dL**, arranca directo el protocolo de **HIPO** con ese valor (primera ingesta y cuenta de 15 minutos, con aviso a la familia). Si no, queda en el registro y en la planilla como *Lectura capilar*.
- **Grasas y fibra:** cada alimento tiene ahora grasas y fibra (opcionales) además de los carbohidratos. Los 141 alimentos de la tabla inicial ya vienen cargados (valores aproximados de USDA FoodData Central y tablas argentinas: conviene confirmarlos con la nutricionista). El plato muestra el total de grasas y fibra debajo de los carbohidratos. **No cambian el cálculo de la dosis**, que sigue siendo solo por carbohidratos; la alta en grasa se sigue marcando a mano.
- **Otro alimento:** lo que se carga como *Otro alimento* (nombre + g de CH de una porción) queda guardado en la tabla COMIDAS como "1 porción" y se sincroniza con todos. Si ya había uno con el mismo nombre, se usa ese.
- **Menús:** un menú es un grupo de alimentos con sus cantidades. Se crea de dos formas: al armar una comida con 2 o más alimentos de la tabla aparece **Guardar como menú**, o en COMIDAS → **Crear menú**. Al buscar un alimento aparecen primero los menús que lo contienen (buscar "ensalada" muestra la ensalada y todos los menús con ensalada); elegir un menú agrega todos sus alimentos con las cantidades, que se pueden cambiar. En COMIDAS se abren para cambiarlos o eliminarlos. Se guardan en la hoja **MENUS** y los ve toda la familia.

## Novedades de la versión 15 (20261202)
- **COMIDAS:** el botón **Agregar alimento** está antes de la lista.
- **Alta en grasa:** el 70 % se redondea **hacia arriba** (4 U → 3 ahora y 1 a las 2 h; 5 → 4 + 1; 10 → 7 + 3). Con 3 U o menos el 70 % redondeado es todo y no queda segunda dosis.
- **Tendencia:** antes del cálculo aparece un cartel. Flecha para arriba: **ACEPTAR** suma 1 U de RAPI; flecha para abajo: **ACEPTAR** resta 1 U (si hay RAPI). Se puede elegir no cambiarla. Vale para las comidas, la corrección y la segunda dosis por grasa, y queda anotado en el registro. Con alta en grasa, primero se ajusta por tendencia y después se separa el 70 %.
- **DATOS:** el archivo del sensor se lee solo, siempre el más nuevo de la carpeta **DATOS_GLUCOSA** de Drive (con el script de la planilla v15). Se sacó el asistente (horarios, unidades, ingestas y datos de ejemplo): las dosis, capilares, comidas e hipos salen del registro de MIDOSIS. Quedan las curvas de las insulinas y el rango.

## Novedades de la versión 14 (20261202)
- **Menú** DOSIS · REGISTRO · COMIDAS · DATOS · SISTEMA (SISTEMA es lo que antes estaba en el engranaje).
- **Corrección de hiperglicemia** (en DOSIS → Otros registros, reemplaza a "Fuera de hora"): calcula solo la RAPI por glicemia según la escala y pide la tendencia. Si pasaron menos de 2 horas desde la última RAPI muestra el aviso con la cuenta regresiva y no deja calcular hasta que se cumplen.
- **Tendencia:** en cada cálculo de RAPI, flecha para arriba → cartel **EVALUAR sumar una unidad por tendencia en alza**; flecha para abajo → **CONSIDERAR una unidad menos por tendencia a la baja**. El número de la dosis no cambia.
- **Alta en grasa** (en las 4 comidas): 70 % de la RAPI ahora, redondeado siempre para abajo, y el resto a las 2 horas, con cuenta regresiva, alarma y registro de la segunda dosis.
- **REGISTRO:** las dosis del día, con flechas y calendario para ver días anteriores; cada registro se puede corregir o anular (también desde los celulares de Mamá y Papá). Los registros del sistema (cambios de dosis y de alimentos) quedan en SISTEMA → Historial de cambios.
- **COMIDAS:** botón **Agregar alimento** debajo de la lista, sin contraseña, con foto; se guarda al tocar "Agregar a la lista". La foto también se puede cambiar en un alimento que ya está. Cambiar valores o quitar uno existente sigue pidiendo la contraseña. 102 alimentos con la foto de la guía Roche.
- **DATOS:** el comparador de insulina teórica vs. glucemia del sensor, adentro de MIDOSIS: se importa el archivo del sensor (FreeStyle Libre / LibreView, Sibionics, Dexcom) y los registros de MIDOSIS (hasta 90 días) se suman solos.
- `vendor/xlsx.full.min.js`: lector de Excel para DATOS (SheetJS, licencia Apache 2.0), incluido para que funcione sin depender de otros sitios.

## Novedades de la versión 10
- **Conteo de carbohidratos:** en Desayuno, Almuerzo, Merienda y Cena se cargan los gramos de carbohidratos. RAPI = gramos × relación ÷ 15 (por ahora **1 U cada 15 g**), **siempre redondeado para abajo**, + corrección. La NPH sigue igual.
- **Corrección nueva:** menos de 180 = 0 · 180–230 = 1 U · 231–280 = 2 U · 281–330 = 3 U · y 1 U más cada 50 (331–380 = 4 U, 381–430 = 5 U…).
- La relación de carbohidratos se cambia en Personalizar → Dosis fijas, con la misma contraseña.
- **Colación:** se pueden anotar los gramos (opcional); solo se registra, no calcula RAPI.
- **Todas las MIDOSIS sincronizadas:** la familia ve los mismos ajustes que el celular de Juane y el registro se actualiza al instante.
- **Avisos al celular y al reloj** (Firebase) con glicemia, tendencia, carbohidratos e insulinas. Ver `registro-familiar/INSTRUCCIONES.md`, paso 7.
- **HIPO en los celulares de la familia:** corre la misma cuenta de 15 minutos y suena la alarma; a los 15 minutos llega además un aviso.

## Novedades de la versión 9
- **Dosis fijas editables** en Personalizar (NPH y RAPI bolo por comida). Para cambiar dosis, corrección o el aviso de glicemia baja hay que desbloquear con la contraseña de Juane o de Mamá/Papá. Cada cambio pide confirmación y queda en el registro con quién lo hizo. "Restablecer apariencia" ya no toca dosis ni corrección.
- **Tendencia** (↑ ↗ → ↘ ↓) en todos los campos de glicemia.
- **Hipoglicemia**: primera ingesta → 15 min con alarma → segunda ingesta → 15 min con alarma → control. Si la glicemia está arriba de 80 con tendencia a subir (↑ o ↗), cartel verde "¡Ya estás bien!". En el registro, la planilla y los mails las hipoglicemias van en rojo con HIPO.
- **Colación**: qué comiste, glicemia y tendencia; queda registrada con cartel de OK.

## Registro familiar (planilla de Google)
En la carpeta `registro-familiar/` está el script (`Codigo.gs`) y la guía paso a paso (`INSTRUCCIONES.md`) para guardar cada dosis en una planilla compartida de Drive y avisar a la familia. Esa carpeta no hace falta subirla al hosting.
