# 🍕 3 Fronteras Pizza – Sistema de pedidos y caja

HTML + CSS + JavaScript puro (sin frameworks). Funciona en celular, tablet y PC, se instala como app (PWA) y
trabaja sin internet: guarda en el dispositivo y sincroniza con **Google Sheets** (base de datos principal)
y **GitHub** (respaldo / base de datos alternativa).

## Roles (PIN inicial → cámbialos en Usuarios)
| Rol | PIN | Qué hace |
|---|---|---|
| Administrador | 1234 | Todo: resumen, menú, usuarios, ajustes, conexión, balances |
| Mesera | 1111 | Toma pedidos por mesa / para llevar, agrega a mesas abiertas, marca entregado |
| Caja | 2222 | Cobra (efectivo / QR / transferencia + foto de comprobante), historial, balances diario-semanal-quincenal-mensual, gastos, cierre de caja, QR y cuenta bancaria |
| Delivery | 3333 | Registra el pedido del cliente y pasa por caja a pagar y recoger |
| Cocina | 4444 | Ve pedidos nuevos → preparando → listo (con aviso sonoro) |

## Puesta en marcha
1. **Hosting**: sube esta carpeta a un repo de GitHub y activa *Settings → Pages* (o abre `index.html` con cualquier servidor estático).
2. **Google Sheets**: crea una hoja → *Extensiones → Apps Script* → pega `backend/Code.gs` → cambia `CLAVE` →
   *Implementar → Aplicación web* (Ejecutar como **Yo**, acceso **Cualquier persona**) → autoriza (incluye Drive, para las fotos de comprobantes).
3. En la app, entra como Administrador → **Ajustes → Google Sheets**: pega la URL `/exec` y la clave → *Guardar y probar*.
   Luego **Subir todo** una vez. (También puedes dejar URL y clave en `js/config.js`.)
4. Otros dispositivos: Ajustes → **Copiar enlace para conectar otro dispositivo** y ábrelo en el celular de la mesera/caja.
5. **GitHub (opcional)**: crea un repo **privado** para datos, un token *fine-grained* con permiso *Contents: Read and write* solo en ese repo,
   y complétalo en Ajustes → GitHub. Se respalda `data/pizzeria.json` cada ~90 s cuando hay cambios.

## Notas
- Los comprobantes y el QR se suben a una carpeta de Drive; sin Sheets configurado se guardan comprimidos dentro del dispositivo.
- Conflictos: gana el cambio más reciente por registro. Los PIN separan funciones del personal, no son seguridad fuerte:
  la protección real es la clave del script y mantener privados URL, clave y token.
- Estructura: `js/db.js` (datos + sync), `pos.js` (pedidos/cocina), `caja.js`, `admin.js`, `app.js` (login/estructura).
