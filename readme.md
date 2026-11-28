# 📚 Biblioteca Maestra de Prompts · v4.0

**Autor:** Vittorio Adesso · *DSI · Copilot, IA y Automatización*

Aplicación web ligera, modular y sin dependencias de backend diseñada para organizar, filtrar, personalizar y ejecutar prompts técnicos y ejecutivos orientados al ecosistema **Microsoft 365, Copilot, Agentes, Power Platform y Automatización**.

---

## ✨ Características Principales

### 1. 📡 Radar Semanal de Microsoft Copilot, IA y Automatización (`COP-001`)
Incluye integrado y listo para usar el prompt maestro de vigilancia tecnológica continua sobre fuentes oficiales de Microsoft (*Roadmap, Message Center, Learn, Tech Community y Blogs oficiales*):
- **Control anti-duplicados y memoria histórica** dentro del mismo hilo de conversación.
- **Comandos rápidos soportados:**
  - `UPDATE`: Ejecuta el informe semanal (últimos 7 días) comparando con informes anteriores.
  - `UPDATE 30 DÍAS`: Amplía el análisis al último mes.
  - `UPDATE ESPECIAL: [TEMA]`: Focaliza el radar en un área concreta (ej. *Copilot Studio, Agentes y MCP, Power Automate, Excel y Power BI*).
  - `MOSTRAR HISTORIAL` / `CREAR RESUMEN MAESTRO DEL HISTORIAL`: Consulta o consolida el registro de novedades ya reportadas.

### 2. ⚡ Rellenador Rápido de Variables (`【...】`)
Al abrir el detalle de cualquier prompt que contenga marcadores entre corchetes japoneses (por ejemplo, `【PEGA EL ERROR】`, `【PEGA DAX】` o `【DESCRIBE】`), la interfaz genera automáticamente campos de entrada interactivos que **sustituyen y resaltan el texto en vivo** antes de copiarlo al portapapeles.

### 3. 🔍 Búsqueda Inteligente y Filtrado Multifaceta
- **Búsqueda instantánea normalizada** (insensible a mayúsculas y tildes) por título, descripción, ID, herramienta, etiquetas o contenido interno del prompt.
- **Filtro rápido `Solo listos`:** Oculta los registros pendientes de migración para mostrar únicamente prompts operativos.
- **Filtros combinables:** Por intención (*Necesidad*), herramienta principal, nivel técnico, frecuencia, público objetivo, idioma, contexto de chat, tipo de entrada y nivel de riesgo.
- **Vista dual y ordenación:** Alterna entre vista de **Tarjetas (`▦`)** y **Lista compacta (`☰`)**, ordenando por relevancia, operativos primero, título o nivel.

### 4. 🧩 Arquitectura Modular y Exportador de 4 Archivos (`</> 4 Archivos`)
El proyecto está diseñado bajo una arquitectura limpia desacoplada en 7 módulos internos (`CATALOG DATA`, `STORE`, `UTILS`, `SERVICES`, `UI`, `MODALS` y `APP`):
- **Modo Autocontenido:** El archivo `Biblioteca_Maestra_Prompts.html` funciona de manera independiente sin necesidad de servidor.
- **Modo Modular (4 Archivos):** Desde el botón **`</> 4 Archivos`** de la cabecera (o desde *Importar / Exportar*), puedes inspeccionar, copiar y descargar el proyecto separado en:
  ```text
  ├── index.html   # Estructura HTML5 semántica y enlaces a recursos
  ├── styles.css   # Tokens de diseño, scrollbars, animaciones y resaltado de variables
  ├── data.js      # Catálogo maestro, Radar Semanal, Backlog y reglas de Gobernanza
  └── app.js       # Lógica de estado, búsqueda, persistencia, modales y eventos
  ```
  > *Nota:* Los 4 archivos utilizan scripts clásicos (`./data.js` + `./app.js`), por lo que funcionan incluso abriendo `index.html` directamente en local (`file://`) sin errores de CORS ni necesidad de levantar un servidor HTTP.

### 5. ✎ Gestión Personal, Favoritos y Backups JSON
- **Mis prompts:** Crea nuevos prompts desde cero, duplica existentes o personaliza copias del catálogo maestro.
- **Favoritos (`★`) y Uso diario (`◷`):** Acceso directo a tus plantillas más habituales.
- **Persistencia local aislada:** Todos tus cambios se guardan en `localStorage` de tu navegador sin alterar el catálogo base.
- **Importación / Exportación:** Exporta tus prompts en `.json`, realiza backups completos (incluyendo favoritos y tema claro/oscuro) e importa archivos en modo *Combinar* o *Reemplazar*.

### 6. ☷ Backlog y ? Gobernanza Global DSI
- **Backlog:** Lista de capacidades pendientes de redacción con promoción directa en un clic al editor de prompts personales.
- **Gobernanza:** Principios corporativos (*Evidencia primero, NO DEMOSTRADO, Datos faltantes, Corrección mínima, Acciones sensibles*) copiables en bloque para usar como *System Prompt*.

---

## 🚀 Instalación y Uso

1. **Uso inmediato:** Abre `Biblioteca_Maestra_Prompts.html` en cualquier navegador moderno (Edge, Chrome, Firefox, Safari).
2. **Despliegue modular (opcional):**
   - Pulsa el botón **`</> 4 Archivos`** en la barra superior.
   - Haz clic en **`Descargar los 4 archivos`**.
   - Guarda `index.html`, `styles.css`, `data.js` y `app.js` en una misma carpeta (en local, red corporativa o biblioteca de documentos).

---

## ⌨️ Atajos de Teclado

| Atajo | Acción |
| :--- | :--- |
| `Ctrl + K` / `Cmd + K` | Enfocar y seleccionar la barra de búsqueda |
| `Esc` | Cerrar cualquier modal abierto (Detalle, Editor, Visor de código) |

---

## 🛠️ Stack Tecnológico

- **HTML5 Semántico**
- **Tailwind CSS** (vía CDN con modo oscuro por clase `.dark`) + **CSS3 Custom Properties**
- **JavaScript Vanilla (ES6+)** sin frameworks externos ni dependencias de compilación
- **Web Storage API (`localStorage`)** y **Clipboard API** con respaldo automático

---

*Desarrollado y mantenido por **Vittorio Adesso**.*
