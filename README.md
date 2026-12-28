# Food Connection: CRM e IA de WhatsApp

Una sola app con cinco partes:

- **Pedidos y consultas:** tablero con todo lo que entra por WhatsApp, por la web o a mano. La IA arma el pedido, pero solo una persona lo confirma, después de ver el pago acreditado.
- **Clientes:** se cargan a mano (nombre y celular obligatorios), desde una planilla o solos cuando escriben, con los datos que traigan. Nadie se duplica: se reconoce por teléfono o mail.
- **Productos:** de acá lee la IA. Se agregan, editan y eliminan productos y rubros. Un cambio de precio se usa en la respuesta siguiente.
- **Operación:** qué hay que entregar y preparar según la fecha de cada pedido, y qué hay que revisar.
- **Ventas:** métricas de los pedidos confirmados, comparadas con el período anterior.

Los clientes piden desde el catálogo web o por WhatsApp; esta app recibe esos pedidos. Trae también una página propia para pedir (`/pedir`), que viene apagada y se prende con `PAGINA_PEDIDOS=si`.

## Ponerla en marcha

Todo se hace desde el navegador, sin terminal:

1. En Vercel, importar este repositorio. Food Connection es un negocio, así que corresponde el plan Pro.
2. En Storage, crear una base Neon y conectarla al proyecto. Vercel carga `DATABASE_URL` solo.
3. En Settings > Environment Variables, agregar `CLAVE_INICIAL` con una frase inventada de 12 caracteres o más.
4. En Deployments, abrir el menú del último y elegir Redeploy: las variables nuevas valen recién desde ahí.
5. Abrir la app. Mientras no haya usuarios, lleva a `/preparar`, que pide la clave inicial, crea las tablas, carga el catálogo y crea el primer usuario.

Con el primer usuario creado, `/preparar` deja de funcionar y `CLAVE_INICIAL` se puede borrar. Queda como administrador. Al resto del equipo se lo agrega desde el panel, en Ajustes (la tuerca), Usuarios. Ahí también se le cambia la contraseña a quien la olvide.

### En la compu

Copiar `.env.example` como `.env`, completar `DATABASE_URL` y correr `npm install`, `npm run db` (crea las tablas; se puede repetir, no borra nada, no pisa productos editados ni trae de vuelta los eliminados) y `npm run dev`. `npm run usuario -- mail@ejemplo.com "Nombre"` crea un usuario o le cambia la contraseña.

### Al publicar una versión nueva

Vercel publica solo cada cambio de `main`. Si la versión suma columnas o tablas, la app pone la base al día sola (`src/actualizaciones.ts`). Ahí solo se agrega: nunca se borra ni se pisa un dato.

Las ramas `claude/**` no generan vista previa (`vercel.json`), porque las vistas previas usan la misma base que la app publicada.

## Conectar WhatsApp

1. En developers.facebook.com, crear una app de tipo empresa y sumarle WhatsApp. Conviene un número nuevo: **no puede ser el de ninguna persona a la que se deriva**.
2. Cargar en Vercel las variables `WHATSAPP_*`, `ANTHROPIC_API_KEY` y `TELEFONO_*`.
3. En la configuración del webhook, poner `https://TU-DOMINIO/api/webhook` y el mismo `WHATSAPP_VERIFY_TOKEN`. Suscribir el campo `messages`.
4. Para que el equipo reciba un aviso por cada consulta, crear una plantilla de utilidad en español de Argentina con cuatro variables: tipo, nombre, teléfono y detalle. Su nombre va en `WHATSAPP_PLANTILLA_AVISO`. Sin plantilla no hay aviso, pero la consulta queda en el tablero y el cliente recibe el enlace igual.
5. Antes de salir, pasar a un token permanente y cargar un medio de pago en Meta. Sin medio de pago, Meta deja de entregar mensajes después de los 1.000 gratis del mes.

Para probar a la IA sin WhatsApp: en el panel, Ajustes, Probar a Coni (solo administradores, necesita `ANTHROPIC_API_KEY`). Corre el mismo código que WhatsApp en una transacción que siempre se deshace, así que no guarda ni manda nada. En la compu: `npm run chat` (necesita `ANTHROPIC_API_KEY` y `TELEFONO_ADMINISTRACION`).

## Saber de dónde viene cada chat

La app carga sola el "Origen del contacto" de quien escribe por primera vez. WhatsApp solo informa el origen de los **anuncios** de Facebook e Instagram que abren un chat. De un botón o un enlace común no avisa nada: se reconoce por el texto que deja escrito. Por eso cada lugar lleva su enlace, con el número de la IA en lugar de `NUMERO` (formato `54911...`):

| Dónde | Enlace |
|---|---|
| Página web | `https://wa.me/NUMERO?text=%C2%A1Hola%21%20Vengo%20de%20la%20p%C3%A1gina%20web%20de%20Food%20Connection.` |
| Catálogo (es el que ya usa su botón) | `https://wa.me/NUMERO?text=Hola%21%20Quer%C3%ADa%20hacer%20una%20consulta%20sobre%20el%20catering.` |
| Instagram | `https://wa.me/NUMERO?text=%C2%A1Hola%21%20Vengo%20de%20Instagram.` |
| Facebook | `https://wa.me/NUMERO?text=%C2%A1Hola%21%20Vengo%20de%20Facebook.` |
| Google | `https://wa.me/NUMERO?text=%C2%A1Hola%21%20Vengo%20de%20Google.` |

Después de "Vengo de..." se puede sumar cualquier texto. Los que se reconocen están en `src/fuentes.ts`. Si el cliente borra el texto y no cuenta cómo llegó, el origen queda vacío. Nunca se pisa uno ya cargado.

## Conectar el formulario de la WordPress

La WordPress manda cada consulta a `/api/formulario` con la clave de `FORMULARIO_CLAVE`. Con WPForms alcanza con este código, en un plugin de fragmentos. Los nombres de la izquierda tienen que coincidir con los títulos de los campos del formulario:

```php
add_action( 'wpforms_process_complete', function ( $fields ) {
    $campos = array( 'Nombre' => 'nombre', 'Teléfono' => 'telefono', 'Email' => 'email', 'Asunto' => 'asunto', 'Mensaje' => 'mensaje' );
    $datos  = array();
    foreach ( $fields as $campo ) {
        if ( isset( $campos[ $campo['name'] ] ) ) {
            $datos[ $campos[ $campo['name'] ] ] = $campo['value'];
        }
    }
    wp_remote_post( 'https://TU-DOMINIO/api/formulario', array(
        'timeout' => 10,
        'headers' => array( 'Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . FC_FORMULARIO_CLAVE ),
        'body'    => wp_json_encode( $datos ),
    ) );
} );
```

La clave se define en `wp-config.php`: `define( 'FC_FORMULARIO_CLAVE', '...' );`

## Conectar el catálogo

Todavía no está conectado. Esta app ya entiende los pedidos tal como los manda el formulario de cateringfc.club, así que alcanza con que su función `createOrder`, después de guardar el pedido, lo reenvíe igual como le llegó:

```js
await fetch("https://TU-DOMINIO/api/pedidos", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${CLAVE}` }, // la misma que FORMULARIO_CLAVE
  body: JSON.stringify(datosDelFormulario),
});
```

Tiene que salir desde esa función y no desde la página, para que la clave no quede a la vista. `CLAVE` va como secreto en Base44.

- Llegan nombre, teléfono, mail, fecha, retiro o envío, horario, dirección, costo de envío, comentarios y productos.
- El total lo calcula esta app con sus precios, sin el envío. Si hay un servicio por persona o un producto que no conoce, el pedido entra igual, sin total, para que lo complete una persona.
- El pedido aparece en "Nueva", a nombre de Luca, y crea la ficha del cliente si no existía.

## Reglas que cumple el código, aunque la IA se equivoque

- El total lo calcula `src/cotizador.ts`. Si la IA escribe un monto que no salió del catálogo, ese mensaje no se manda y la charla pasa a una persona.
- Un mensaje que parece confirmar un pago tampoco se manda.
- Alergias y celiaquía no llegan a la IA: van directo a una persona.
- Después de derivar, la IA queda en pausa 12 horas con ese cliente. Se puede cambiar desde su ficha.

## Dónde cambiar cada cosa

| Qué | Dónde |
|---|---|
| Quién atiende cada tema | `REPARTO` en `src/derivacion.ts` (lo dudoso dice "A CONFIRMAR") |
| Tono y reglas de la IA | `src/prompt.ts` |
| Productos y precios | Panel, Productos |

## Fusionarla con la app actual

Los productos conservan los id de la app actual y los contactos tienen `id_externo`. Clientes, pedidos y productos se descargan en CSV desde el panel.

## Historial de cambios

Cada dato que cambia en un pedido, un cliente o un producto queda en la tabla `cambios`: cómo estaba, cómo quedó, quién lo hizo, cuándo y desde dónde. Se ve en su ficha. Todo lo que escriba en esas tres tablas tiene que pasar por `cambiar`, `cargar` o `conRegistro` (`src/cambios.ts`), que guardan el dato y su registro en la misma operación.

La tabla `actividad` sigue aparte: tiene las notas y los cambios de etapa que hizo una persona, y de ahí sale "Deshacer".

## Propiedades

En Ajustes, Propiedades, un administrador suma datos propios a clientes, pedidos y productos. Las definiciones van en la tabla `propiedades` y los valores en la columna JSONB `propiedades` de cada tabla, con el nombre interno como clave.

- El nombre interno y el tipo no cambian después de crearla. Archivar una propiedad o una opción la oculta y conserva lo cargado.
- Las que vienen con la app están en `src/sistema.ts`. Un administrador les cambia nombre, grupo, orden, si se exigen al cargar a mano y el nombre de algunas opciones. Solo se guarda lo que cambió, en `propiedades_sistema`. El nombre interno, el tipo, las etapas y los responsables no se tocan, y la IA usa siempre los textos del código.
- Lo obligatorio se exige solo al cargar a mano (`validarCarga`). Lo que entra por WhatsApp, la web o una planilla nunca se frena.
- La IA no las lee ni las escribe.

## Tableros

Operación y Ventas toman todo de `src/metricas.ts`, donde cada métrica está definida una sola vez con su explicación. El número sale de sumar su lista de pedidos, y al tocarlo se abre esa misma lista. Los filtros quedan en la dirección de la página, así que se puede guardar o compartir.

- Lo vendido va por el día en que se confirmó el pago. El envío va aparte.
- El embudo, la conversión y el tiempo por etapa van por el día en que entró el pedido. No cuentan reclamos, alergias ni comprobantes.
- Si un total no coincide con la suma de sus productos, se muestra la diferencia. No se corrige sola.

## Permisos

| | Mirar | Cargar, editar, confirmar pagos y descargar | Eliminar | Ajustes |
|---|---|---|---|---|
| Administrador | Sí | Sí | Sí | Sí |
| Data entry | Sí | Sí | No | No |
| Lector | Sí | No | No | No |

Qué puede cada uno está en `src/permisos.ts`. Cada acción del servidor empieza con `exigirPermiso`; que la pantalla esconda un botón no alcanza. Siempre queda al menos un administrador.

## Pruebas

`npm test` corre con una base en memoria, sin llamar a Meta ni a Claude. `npm run tipos` revisa los tipos.
