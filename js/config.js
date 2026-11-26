// Configuración por defecto. También se puede cambiar desde la app (Ajustes > Conexión).
// Si ya tienes tu Web App de Google Apps Script, pega aquí la URL y la clave para que
// todos los dispositivos se conecten solos.
window.APP_CONFIG = {
  sheetsUrl: '',      // URL de la Web App (termina en /exec)
  sheetsKey: '',      // Clave secreta (la misma que pones en backend/Code.gs)
  ghRepo: '',         // "usuario/repositorio" privado para respaldo/base de datos
  ghBranch: 'main',
  ghPath: 'data/pizzeria.json',
  ghToken: ''         // Token fine-grained con permiso Contents: read/write SOLO en ese repo
};
