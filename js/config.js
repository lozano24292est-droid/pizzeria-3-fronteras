// Configuración por defecto. También se puede cambiar desde la app (Ajustes > Conexión).
// Si ya tienes tu Web App de Google Apps Script, pega aquí la URL y la clave para que
// todos los dispositivos se conecten solos.
window.APP_CONFIG = {
  sheetsUrl: 'https://script.google.com/macros/s/AKfycbxAhSfJGn37-oVWtsddMyiKlHqHWWAVXPPajaNfCyrCF60Ge3XQs_fltuid_3pzRvnxBg/exec',
  sheetsKey: 'NDvpNOnDMEgwhszpMswU8cgFySZThsvk',
  ghRepo: '',         // "usuario/repositorio" privado para respaldo/base de datos
  ghBranch: 'main',
  ghPath: 'data/pizzeria.json',
  ghToken: ''         // Token fine-grained con permiso Contents: read/write SOLO en ese repo
};
