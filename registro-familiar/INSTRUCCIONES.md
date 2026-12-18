# MIDOSIS · Configurar el registro familiar (versión 27)

Cada dosis confirmada en el teléfono del usuario principal se guarda en una **Planilla de Google** dentro de la carpeta compartida de Drive. Cada vez que se guarda una dosis, la familia recibe un aviso en el celular. Los demás teléfonos ven el registro en MIDOSIS en modo solo lectura.

Se configura una sola vez y tarda unos 10 minutos. Hacelo desde la compu, con la cuenta de Google del usuario principal.

## 1. Crear la planilla
1. En Google Drive, entrá a la carpeta compartida de la familia.
2. Nuevo → **Hojas de cálculo de Google** → Hoja de cálculo en blanco.
3. Ponele de nombre **MIDOSIS Registro**.

## 2. Pegar el script
1. En la planilla: menú **Extensiones → Apps Script**.
2. Borrá todo lo que aparece en el editor y pegá el contenido completo de `Codigo.gs`.
3. Arriba de todo, cambiá las dos claves por palabras tuyas, distintas entre sí:
   - `CLAVE_ESCRITURA`: la usa solo el teléfono del usuario principal.
   - `CLAVE_LECTURA`: la usan los teléfonos de la familia.
4. Guardá (ícono del disquete).

## 3. Crear las hojas y dar permisos
1. En la barra de arriba del editor, elegí la función **configurar** y tocá **Ejecutar**.
2. Google pide permisos: elegí tu cuenta → **Configuración avanzada** → **Ir a MIDOSIS (no seguro)** → **Permitir**. Ese aviso aparece siempre con scripts propios; el script es tuyo y solo toca esta planilla.
3. En la planilla aparece la hoja **Registro**.

## 4. (Ya no hace falta)
Desde la versión 27 MIDOSIS no manda mails. Si tenés la hoja **Familia**, no se usa más: la podés borrar.

## 5. Publicar el script
1. En el editor: **Implementar → Nueva implementación**.
2. Tipo (ícono del engranaje): **Aplicación web**.
3. Ejecutar como: **Yo**. Quién tiene acceso: **Cualquier usuario**.
4. **Implementar** y copiá la **URL de la aplicación web** (termina en `/exec`).

"Cualquier usuario" significa que la dirección responde sin pedir cuenta de Google; lo que protege los datos son las claves. No compartas la dirección ni las claves fuera de la familia.

## 6. Configurar los teléfonos
**Usuario principal**
1. MIDOSIS → Personalizar → **Registro familiar** → **Usuario principal**.
2. Pegá la dirección y la **clave de escritura** → **Probar conexión**. Tiene que decir "Conectado como usuario principal".

**Familia** (cada teléfono)
1. Instalá MIDOSIS desde el mismo link.
2. Personalizar → **Registro familiar** → **Familia (solo lectura)**.
3. Pegá la misma dirección y la **clave de lectura** → **Probar conexión**.
4. En ese teléfono desaparece la carga de dosis y queda el registro de los últimos días. Se actualiza solo cada 2 minutos, o con **Actualizar**.

Para que la familia también abra la planilla directo, compartila desde Drive con permiso de **Lector**.

## 7. Avisos al celular y al reloj (versión 10)
Con esto, cada vez que Juane registra algo, los celulares de la familia reciben una notificación con la glicemia, la tendencia y las insulinas, **aunque MIDOSIS esté cerrada**. Si el celular le pasa las notificaciones al reloj, también llegan al reloj. En una hipoglicemia llega un aviso con la hora en que hay que volver a medir y, a los 15 minutos, otro aviso de "Pasaron 15 minutos". Si MIDOSIS está abierta, además corre la cuenta en pantalla y suena la alarma.

Los avisos los manda **Firebase** (de Google, gratis). Se configura una sola vez, desde la compu:

**7.1 Crear el proyecto**
1. Entrá a https://console.firebase.google.com con la cuenta de Google del usuario principal.
2. **Crear un proyecto** → nombre **MIDOSIS** → Google Analytics: **no hace falta** → Crear.

**7.2 Registrar la app web** → `FIREBASE_WEB`
1. En la página del proyecto, tocá el ícono **Web** (`</>`) para agregar una app. Apodo: **MIDOSIS**. No marques Hosting. **Registrar app**.
2. Aparece un bloque `const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };`.
3. Copiá **desde la llave `{` hasta la llave `}`** y pegalo en el script en lugar del `null` de `FIREBASE_WEB`:
   `var FIREBASE_WEB = { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." };`

**7.3 Clave de los avisos web** → `FIREBASE_VAPID`
1. Engranaje (arriba a la izquierda) → **Configuración del proyecto** → pestaña **Cloud Messaging**.
2. Fijate que **API de Firebase Cloud Messaging (V1)** diga **Habilitada**.
3. Abajo, en **Configuración web → Certificados push web**, tocá **Generar par de claves**.
4. Copiá la clave (empieza con `B`, es larga) y pegala entre comillas: `var FIREBASE_VAPID = 'BEx...';`

**7.4 Permiso para mandar avisos** → `FIREBASE_CUENTA`
1. **Configuración del proyecto** → pestaña **Cuentas de servicio** → **Generar nueva clave privada** → **Generar clave**. Se descarga un archivo `.json`.
2. Abrilo con un editor de texto (TextEdit), copiá **todo** (desde `{` hasta `}`) y pegalo en lugar del `null`: `var FIREBASE_CUENTA = { "type": "service_account", ... };`
3. Ese archivo es una llave: no lo mandes por mail ni lo subas a GitHub. Después de pegarlo, podés borrarlo de Descargas.

**7.5 Publicar**
1. Guardá el script (disquete).
2. Elegí la función **configurar** → **Ejecutar**. Google pide permisos nuevos (conectarse a servicios externos y usar temporizadores): **Permitir**. Se crea la hoja **Avisos**.
3. **Implementar → Administrar implementaciones** → lápiz → Versión: **Nueva versión** → Implementar.

**7.6 En cada celular de la familia**
1. MIDOSIS → Personalizar → **Registro familiar** → **Familia (solo lectura)** (dirección + clave de lectura, como en el paso 6).
2. En **Avisos en este celular**: escribí el nombre (por ejemplo *Mamá*) → **Activar avisos** → cuando el celular pregunte, **Permitir** notificaciones.
3. Tocá **Mandar aviso de prueba**: tiene que llegar en unos segundos. En la planilla, la hoja **Avisos** muestra cada celular anotado.
4. iPhone: los avisos solo funcionan con MIDOSIS **instalada en la pantalla de inicio** (Compartir → Agregar a pantalla de inicio) y abierta desde ese ícono.

**7.7 Que suene fuerte y llegue al reloj**
- **Android**: Ajustes → Aplicaciones → MIDOSIS (o Chrome) → Notificaciones → permitidas, con sonido y ventana emergente. Si usan "No molestar", agreguen MIDOSIS como excepción. En Samsung, sacá MIDOSIS/Chrome de "Optimizar batería" para que no se demoren.
- **Galaxy Watch**: app **Galaxy Wearable** → Notificaciones → activá MIDOSIS (o Chrome).
- **Reloj con Wear OS / Pixel Watch**: app del reloj en el celular → Notificaciones → que no esté bloqueada MIDOSIS/Chrome.
- **Apple Watch**: con MIDOSIS instalada en el iPhone y sus notificaciones activadas, el reloj las repite solo.

**Cómo funciona el aviso de los 15 minutos de HIPO:** lo manda el celular de Juane cuando termina su cuenta. Si ese celular no lo pudo mandar (por ejemplo, MIDOSIS quedó en segundo plano), lo manda la planilla con un temporizador de Google, que puede demorarse unos minutos. Con MIDOSIS abierta en el celular de la familia, la cuenta y la alarma son exactas. Con MIDOSIS cerrada, lo que suena es la notificación del celular: con el sonido de notificación, no con la alarma larga.

## 8. Tabla de alimentos (hoja COMIDAS) y foto del plato (versiones 12 y 13)
**Desde la versión 13** la tabla se llama **COMIDAS**: es una pestaña propia en MIDOSIS (DOSIS / COMIDAS, arriba de todo) y una hoja de la planilla con ese nombre. Si tenías la hoja **Alimentos** de la versión 12, el script la renombra solo y le suma las columnas **Grupo** y **Fuente** sin tocar lo que ya había. La primera vez que el celular de Juane abre la versión 13 carga la tabla inicial (141 alimentos del plan de la nutricionista, la guía Roche y tablas rioplatenses) y queda anotado en el registro como **Carga inicial de comidas**. Lo marcado *revisar con la nutricionista* conviene confirmarlo con ella.

**Hoja COMIDAS.** MIDOSIS arma la comida con una tabla propia: cuántos gramos de carbohidratos tiene cada alimento. Se carga de dos maneras, y las dos quedan iguales:
- En el celular de Juane: pestaña **COMIDAS** → Desbloquear para editar (contraseña de Juane o de la familia) → **Agregar alimento** → **Guardar alimentos**.
- En la compu: hoja **COMIDAS** de la planilla, una fila por alimento:

| ID (no tocar) | Alimento | Medida (g o unidad) | Cantidad de referencia | Carbohidratos (g) | Grupo | Fuente |
|---|---|---|---|---|---|---|
| *(lo completa el script)* | Arroz blanco cocido | g | 140 | 30 | Cereales, pastas y papas | Nutricionista |
| | Pan de molde (1 feta) | unidad | 1 | 15 | Panes y galletitas | Nutricionista |

Grupo y Fuente son opcionales.

- **Medida:** `g` (se pesa) o `unidad` (un pan, una banana, una galletita). Para "4 galletitas = X g", poné unidad · 4 · X.
- Números con **una decimal como máximo** (coma o punto). Un alimento por gramos no puede tener más carbohidratos que su peso: MIDOSIS no usa esa fila y avisa.
- La columna **ID** la llena el script. No la cambies. Para borrar un alimento, borrá la fila entera (clic derecho → Eliminar fila).
- Los cambios hechos a mano en la hoja le llegan al celular de Juane cuando abre MIDOSIS, y quedan anotados en el registro como **Cambio de alimentos · por Planilla** (con mail y aviso a la familia). Los cambios desde MIDOSIS quedan como **Cambio de alimentos · por Juane** (o Mamá/Papá).
- Si una fila tiene datos incompletos o raros, MIDOSIS avisa en la pestaña COMIDAS qué fila es y por qué. Esa fila no se usa.

**Armar la comida.** En Desayuno, Almuerzo, Merienda, Cena y Colación: **+ Agregar alimento** → elegir de la tabla → escribir los gramos o unidades. MIDOSIS suma los carbohidratos (redondeado para abajo) y llena **Carbohidratos de la comida**; ese número se puede cambiar a mano antes de OK. Lo que comió queda en la columna **Comida** del registro, en el mail y en el aviso.

**Foto del plato.** **Sacar foto** o **Foto de la galería** en la misma pantalla. La foto se achica en el celular y se guarda en Drive: en la carpeta compartida cuyo link pegues en `CARPETA_FOTOS_LINK` (arriba de todo en el script), o, si lo dejás vacío, en la carpeta **MIDOSIS fotos** que el script crea al lado de la planilla. La dirección queda en la columna **Foto**, el mail la muestra y la familia la abre con **Ver foto del plato** (con una cuenta de Google que tenga acceso a la carpeta compartida). Sin internet, la foto queda en el celular y sube sola después; el registro de la dosis no espera a la foto.

## 9. Asistente por texto y voz (versión 17)
En DOSIS aparece **DECIR O ESCRIBIR** (solo en el celular de Juane). Juane dice o escribe lo que quiere registrar
("almuerzo, 140 g de arroz y una manzana, tengo 180 estable"); el script se lo pasa a la API de Claude, que solo
**entiende** y devuelve los datos. Si algo genera duda, **pregunta**. MIDOSIS completa la pantalla de siempre y
**calcula con sus reglas**; nada se registra sin confirmar. La IA nunca ve los gramos de carbohidratos ni calcula dosis.

Entiende: comidas (desayuno, almuerzo, merienda, cena, con alimentos de COMIDAS y **menús**), colación,
corrección de hiperglicemia, lectura capilar, HIPO, NPH de la noche, segunda dosis por grasa y las unidades de RAPI
que diga Juane (si no coinciden con la regla, el resultado muestra las dos y manda la regla). Usa siempre la tabla
COMIDAS y los MENUS **como están en la planilla en ese momento**: lo que agregue cualquiera entra solo.

### Poner la clave de la API (una vez)
1. Crear la clave en la Consola de Claude (ver la guía en `EMPEZAR-ACA.md`).
2. Apps Script → **⚙ Configuración del proyecto** (rueda a la izquierda) → abajo, **Propiedades del script** →
   **Agregar propiedad del script** → Propiedad: `ANTHROPIC_API_KEY` · Valor: la clave (`sk-ant-...`) → **Guardar**.
   **No** la pegues en el código: el código va al repo público.
3. En el editor, elegí la función **probarBot** → **Ejecutar**. Tiene que decir `anda` y mostrar lo que entendió.
   La primera vez pide permiso para "conectarse a un servicio externo": aceptalo.

### Costos y topes
- Cada pedido cuesta menos de una décima de centavo de dólar (modelo `claude-haiku-5-5`); un mes normal, centavos.
- Tope en el script: **150 pedidos por día** (`BOT_MAX_DIA`). Tope de plata: el límite mensual de la Consola (US$ 5).
- Hoja **BOT**: cada pedido con lo que dijo Juane, lo que entendió, la pregunta, tokens y costo aproximado. Se puede borrar.

## 10. Sensor FreeStyle (versión 23)
1. **Cuenta:** en la app FreeStyle LibreLink de Juane → Menú o Perfil → Aplicaciones conectadas → LibreLinkUp → Conectar o Administrar → Agregar contacto,
   con el mail de MIDOSIS. En otro celular, instalar LibreLinkUp, crear la cuenta con ese mail y aceptar. Ahí se tiene que ver la glucosa.
2. **Archivo:** en Apps Script, **+ → Secuencia de comandos**, nombre `Sensor`, y pegar `Sensor.gs` completo (si estaba el beta1, reemplazarlo).
3. **Clave:** Configuración del proyecto → Propiedades de la secuencia de comandos: `LIBRE_MAIL` y `LIBRE_CLAVE` (la de LibreLinkUp). Nunca en el código ni en GitHub.
4. **Probar:** ejecutar `libreProbar`. Tiene que decir CONEXION OK, con un valor y una hora que coincidan con la app de Juane.
5. **Encender:** desde MIDOSIS → SENSOR → Recepción de datos, o ejecutando `libreActivar`.

La planilla consulta cada 5 minutos, y cada minuto mientras alguien tiene MIDOSIS abierta. Las lecturas quedan en la hoja **GLUCOSA**;
las alarmas de cada celular, en la hoja **Avisos** (columna Alarmas de glucosa).

## Actualizar a la versión 27 (si ya tenías el script instalado)
Los mismos pasos de siempre. Sirve también si no llegaste a instalar las anteriores.
1. Copiá a un costado, del `Codigo` que tenés: **las dos claves** (`CLAVE_ESCRITURA` y `CLAVE_LECTURA`), los 3 datos de Firebase, `CARPETA_FOTOS_LINK` y `CARPETA_SENSOR_LINK`.
2. Borrá todo en `Codigo`, pegá el `Codigo.gs` nuevo y volvé a poner esos datos, iguales.
3. Borrá todo en `Sensor` y pegá el `Sensor.gs` nuevo.
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.** No hace falta ejecutar **configurar**.

Nuevo en la 27: no manda más mails y agrega la columna **Día** al final de la hoja Registro (la primera vez completa también las filas que ya estaban). La hoja **Familia** ya no se usa.

## Actualizar a la versión 26 (si ya tenías el script instalado)
Los mismos pasos de siempre. Sirve también si no llegaste a instalar la 24 o la 25.
1. Copiá a un costado, del `Codigo` que tenés: **las dos claves** (`CLAVE_ESCRITURA` y `CLAVE_LECTURA`), los 3 datos de Firebase, `CARPETA_FOTOS_LINK` y `CARPETA_SENSOR_LINK`.
2. Borrá todo en `Codigo`, pegá el `Codigo.gs` nuevo y volvé a poner esos datos, iguales.
3. Borrá todo en `Sensor` y pegá el `Sensor.gs` nuevo.
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.** No hace falta ejecutar **configurar**.

Nuevo en la 26: acepta registros cargados después, con su día y su hora, y permite corregir el día.

## Actualizar a la versión 25 (si ya tenías el script instalado)
Son los mismos pasos que para la 24, y sirve también si no llegaste a instalarla.
1. Copiá a un costado, del `Codigo` que tenés: **las dos claves** (`CLAVE_ESCRITURA` y `CLAVE_LECTURA`), los 3 datos de Firebase, `CARPETA_FOTOS_LINK` y `CARPETA_SENSOR_LINK`.
2. Borrá todo en `Codigo`, pegá el `Codigo.gs` nuevo y volvé a poner esos datos, iguales.
3. Borrá todo en `Sensor` y pegá el `Sensor.gs` nuevo. El mail y la clave de LibreLinkUp están en Propiedades: no se tocan.
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.** No hace falta ejecutar **configurar**.

Nuevo en la 25: el asistente entiende deporte y humor, y los celulares con la app de MIDOSIS reciben por ahí los avisos de cada registro.

## Actualizar a la versión 24 (si ya tenías el script instalado)
1. Copiá a un costado, del `Codigo` que tenés: **las dos claves** (`CLAVE_ESCRITURA` y `CLAVE_LECTURA`), los 3 datos de Firebase, `CARPETA_FOTOS_LINK` y `CARPETA_SENSOR_LINK`.
2. Borrá todo en `Codigo`, pegá el `Codigo.gs` nuevo y volvé a poner esos datos, iguales.
3. Borrá todo en `Sensor` y pegá el `Sensor.gs` nuevo. El mail y la clave de LibreLinkUp están en Propiedades: no se tocan.
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.** No hace falta ejecutar **configurar**.
5. En MIDOSIS → DATOS, tocá **Traer el historial de antes** (una sola vez, desde cualquier celular).

Si cambia una clave por error, los celulares y el guardián dejan de leer: MIDOSIS avisa "Clave incorrecta".

## Actualizar a la versión 23 (si ya tenías el script instalado)
1. Copiá a un costado los 3 datos de Firebase y `CARPETA_FOTOS_LINK`. Borrá todo en `Codigo`, pegá el `Codigo.gs` nuevo y volvé a ponerlos.
2. Agregá `Sensor.gs` y hacé el punto 10.
3. Ejecutá **configurar** (agrega las columnas nuevas y la hoja GLUCOSA).
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.**

## Actualizar a la versión 22 (si ya tenías el script instalado)
1. Copiá a un costado los 3 datos de Firebase y `CARPETA_FOTOS_LINK`. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a ponerlos
   (las claves y el link de DATOS_GLUCOSA ya vienen en el de la Mac). La clave de la API sigue en Propiedades del script.
2. Si venís de la 20 o antes, ejecutá **configurar** (crea la hoja **REGISTRO fotos**). Desde la 21 no hace falta.
3. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.**

Nuevo en la 22: la app pide la foto grande a la planilla para verla adentro (sin ir a Drive) y la miniatura de las fotos viejas
sale de la miniatura chica de Drive. Si la primera vez Apps Script pide permisos de nuevo, aceptalos.

## Actualizar a la versión 21 (si ya tenías el script instalado)
1. Copiá a un costado los 3 datos de Firebase y `CARPETA_FOTOS_LINK`. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a ponerlos
   (las claves y el link de DATOS_GLUCOSA ya vienen en el de la Mac). La clave de la API sigue en Propiedades del script.
2. Ejecutá **configurar** (crea la hoja **REGISTRO fotos**).
3. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.**

## Actualizar a la versión 17 (si ya tenías el script instalado)
1. Copiá a un costado los 3 datos de Firebase y `CARPETA_FOTOS_LINK`. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a ponerlos.
2. Ejecutá **configurar** (crea la hoja BOT; si venís de la 15, también lo de la 16).
3. Poné la clave de la API en Propiedades del script (sección 9) y ejecutá **probarBot**.
4. **Implementar → Administrar implementaciones → lápiz → Nueva versión → Implementar.**

## Actualizar a la versión 16 (si ya tenías el script instalado)
Igual que siempre: copiá a un costado tus claves, los tres datos de Firebase, `CARPETA_FOTOS_LINK` y `CARPETA_SENSOR_LINK`, pegá el `Codigo.gs` nuevo, volvé a ponerlos, ejecutá **configurar** y publicá **Nueva versión** (Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión). Si venías de la versión 14, hacé también el paso de la 15 (abajo).

Qué cambia con la versión 16:
- **configurar** agrega dos columnas a la hoja COMIDAS (**Grasas (g)** y **Fibra (g)**) y crea la hoja **MENUS**. No toques las columnas *ID* ni *Detalle* de MENUS: la app las usa para armar el menú.
- El registro acepta el tipo **Lectura capilar** (mail y aviso como cualquier otro registro).
- Juane y la familia pueden crear, cambiar y borrar menús, igual que los alimentos.
- Con el script viejo la app sigue andando: los menús quedan solo en el celular donde se crearon hasta que actualices.

## Actualizar a la versión 15 (si ya tenías el script instalado)
Igual que la versión 14 (abajo): copiá a un costado tus claves, los tres datos de Firebase y `CARPETA_FOTOS_LINK`, pegá el `Codigo.gs` nuevo, volvé a ponerlos, ejecutá **configurar** y publicá **Nueva versión**. Si todavía no habías hecho la versión 14, hacé también su paso 4 (archivo de fotos).

Nuevo en la versión 15: **datos del sensor desde Drive.** Arriba del script está:
```
var CARPETA_SENSOR_LINK = '';
```
Pegá entre las comillas el link de la carpeta de Drive donde guardan los archivos que exporta el sensor (en Drive: clic derecho en la carpeta **DATOS_GLUCOSA** → Compartir → Copiar vínculo). MIDOSIS → DATOS usa siempre **el archivo más nuevo** de esa carpeta (CSV de LibreView/FreeStyle, Excel de Sibionics, Dexcom, o una Planilla de Google). Si en la carpeta hay un diario de Sibionics (nombre con "Logdata"), también se suma el más nuevo. Al ejecutar **configurar** puede pedir de nuevo permisos (para leer esa carpeta): aceptá.

## Actualizar a la versión 14 (si ya tenías el script instalado)
1. Abrí la planilla → **Extensiones → Apps Script**.
2. Copiá a un costado **tus dos claves**, **los tres datos de Firebase** (`FIREBASE_WEB`, `FIREBASE_VAPID`, `FIREBASE_CUENTA`) y el link de **`CARPETA_FOTOS_LINK`**.
3. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a poner esos datos.
4. **Fotos de los alimentos (guía Roche):** antes del paso 5, subí el archivo `MIDOSIS-fotos-comidas-v14.json` a la carpeta de las fotos (la de `CARPETA_FOTOS_LINK`, o *MIDOSIS fotos* al lado de la planilla). No lo cambies de nombre.
5. Arriba elegí la función **configurar** → **Ejecutar**. Crea la hoja **COMIDAS fotos**, suma las columnas **Correcciones** y **Anulado** en Registro y **Rol** en Avisos, y carga las 102 fotos (sin pisar fotos que ya hayan sacado ustedes). Si subiste el archivo después, ejecutá **cargarFotosComidas**.
6. **Implementar → Administrar implementaciones → lápiz → Versión: Nueva versión → Implementar.** La dirección /exec no cambia.

Qué cambia con la versión 14:
- **La familia (clave de lectura) ahora puede** corregir o anular registros, cambiar las dosis fijas (con la contraseña de Mamá/Papá en MIDOSIS) y agregar alimentos y fotos. No puede registrar dosis nuevas: eso sigue siendo del celular de Juane.
- Cada corrección queda en la columna **Correcciones** (fecha, quién y qué cambió) y llega por mail y aviso. Un registro anulado queda tachado con **Anulado = SI** (no se borra).
- **Dosis fijas:** gana el cambio más nuevo, venga del celular de Juane o del de Mamá/Papá, y llega a todos.
- **Comida alta en grasa:** a las 2 horas de la primera dosis llega el aviso **Segunda dosis de RAPI** a todos los celulares con avisos activados, también al de Juane (en SISTEMA → Avisos en este celular). Si la segunda dosis se registra o se cancela antes, el aviso no sale.

## Actualizar a la versión 13 (si ya tenías el script instalado)
Igual que para la versión 12 (abajo): pegá el `Codigo.gs` nuevo conservando **tus dos claves**, **los tres datos de Firebase** y **`CARPETA_FOTOS_LINK`**, ejecutá **configurar** y publicá **Nueva versión**. La hoja **Alimentos** pasa a llamarse **COMIDAS** y suma las columnas Grupo y Fuente sola. Si venís de la versión 11, hacé también el permiso de Drive del paso 4 de abajo.

## Actualizar a la versión 12 (si ya tenías el script instalado)
1. Abrí la planilla → **Extensiones → Apps Script**.
2. Copiá a un costado **tus dos claves** y **los tres datos de Firebase** (`FIREBASE_WEB`, `FIREBASE_VAPID` entre comillas simples, `FIREBASE_CUENTA`).
3. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a poner las claves y los datos de Firebase.
   - **Carpeta de las fotos:** en Drive, clic derecho en la carpeta compartida de la familia → **Compartir → Copiar vínculo**, y pegalo entre las comillas de `var CARPETA_FOTOS_LINK = '';`. Si preferís que no se mezclen con el resto, creá adentro una subcarpeta (ej: *Fotos MIDOSIS*) y pegá el link de esa: hereda el mismo acceso.
4. Guardá → elegí la función **configurar** → **Ejecutar**. Google pide un permiso nuevo: **ver y administrar archivos de Drive** (para guardar las fotos). Configuración avanzada → Ir a MIDOSIS → **Permitir**. Se crea la hoja **COMIDAS** (y la carpeta **MIDOSIS fotos** solo si dejaste el link vacío). Si el link está mal, **configurar** lo avisa con un error que dice qué hacer.
5. **Implementar → Administrar implementaciones** → lápiz → Versión: **Nueva versión** → Implementar. La dirección no cambia.
6. La hoja Registro suma sola las columnas **Comida** y **Foto** con el primer registro nuevo.

Si no hacés el paso 4, las fotos no se pueden guardar: MIDOSIS las deja en el celular y lo avisa en el registro.

## Actualizar a la versión 10 (si ya tenías el script instalado)
Igual que para la versión 9 (abajo): pegá el `Codigo.gs` nuevo, volvé a poner **tus dos claves**, completá los datos de Firebase (paso 7), ejecutá **configurar** y publicá **Nueva versión**. La hoja Registro suma sola la columna **Carbohidratos (g)**.

## Actualizar a la versión 9 (si ya tenías el script instalado)
1. Abrí la planilla → **Extensiones → Apps Script**.
2. Copiá tus dos claves (`CLAVE_ESCRITURA` y `CLAVE_LECTURA`) a un costado.
3. Borrá todo, pegá el `Codigo.gs` nuevo y volvé a poner tus dos claves.
4. Guardá → **Implementar → Administrar implementaciones** → lápiz → Versión: **Nueva versión** → Implementar. La dirección no cambia.
5. La hoja **Registro** suma sola 4 columnas al final (Tipo, Tendencia, Detalle, Usuario) con el primer dato nuevo. Las filas viejas no se tocan.

## Cómo funciona
- **Sin internet:** la dosis queda guardada en el teléfono como "pendiente" y se envía sola cuando vuelve la conexión. Nunca se duplica: cada dosis tiene un código único.
- **Qué se guarda:** fecha, hora, momento, glicemia, tendencia (↑ ↗ → ↘ ↓), carbohidratos (g), NPH, RAPI (por carbohidratos —columna "RAPI bolo"—, corrección y total), si fue fuera de horario, y el tipo de registro:
  - **Dosis** (como siempre).
  - **HIPO**: cada paso de una hipoglicemia (Primera ingesta, Segunda ingesta, Ya está bien, Control: todavía no está bien). La fila queda **en rojo**. También queda en rojo cualquier registro con glicemia menor a 70.
  - **Colación**: qué comió (columna Detalle; si se armó con la tabla, también la columna Comida) y la glicemia.
  - **Cambio de dosis** y **Cambio de alimentos**: qué se cambió y quién (Juane, Mamá/Papá o Planilla).
- **Mails:** desde la versión 27 no se mandan.
- **CSV:** en la planilla, Archivo → Descargar → Valores separados por comas (.csv).
- **Lo que no se envía:** Fuera de hora con 0 U (glicemia menor a 180) no se registra. Una comida con 0 U sí se registra, para que quede qué comió.
- **Ajustes compartidos:** cada vez que se cambian dosis, relación de carbohidratos o corrección en el celular de Juane, quedan publicados en la planilla y los celulares de la familia muestran las mismas tablas.

## Si cambiás el script más adelante
Implementar → **Administrar implementaciones** → lápiz → Versión: **Nueva versión** → Implementar. Así la dirección no cambia y los teléfonos siguen funcionando.
