/**
 * LEAD at ULima · Envío de correos desde una cuenta de Gmail (Google Apps Script)
 *
 * Cómo instalarlo (una sola vez, con la cuenta lead.at.ulima@gmail.com):
 *  1. Entra a https://script.google.com → "Nuevo proyecto". Borra lo que haya y pega este archivo.
 *  2. Cambia SECRET por una clave larga (la misma que pondrás en EMAIL_WEBHOOK_SECRET).
 *  3. Implementar → Nueva implementación → tipo "Aplicación web".
 *       - Ejecutar como: Yo
 *       - Quién tiene acceso: Cualquier usuario
 *     Autoriza los permisos que pide Google (es tu propio script).
 *  4. Copia la URL que termina en /exec y ponla en EMAIL_WEBHOOK_URL (Vercel y .env.local).
 *
 * Si cambias este código, usa "Gestionar implementaciones" → editar → "Nueva versión"
 * para que la misma URL use el código nuevo.
 */

var SECRET = "CAMBIA-ESTA-CLAVE";
var SENDER_NAME = "LEAD at ULima";

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (data.secret !== SECRET) return json_({ ok: false, error: "clave incorrecta" });
    if (!data.to || !data.subject) return json_({ ok: false, error: "faltan datos" });
    MailApp.sendEmail({
      to: data.to,
      subject: data.subject,
      body: data.text || "",
      htmlBody: data.html || undefined,
      name: SENDER_NAME,
    });
    return json_({ ok: true, remaining: MailApp.getRemainingDailyQuota() });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** Abrir la URL en el navegador muestra cuántos correos quedan hoy */
function doGet() {
  return json_({ ok: true, remaining: MailApp.getRemainingDailyQuota() });
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
