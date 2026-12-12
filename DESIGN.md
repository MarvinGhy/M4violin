# DESIGN.md — M4Violin ("El Concierto Interactivo")

## 1. Identidad y Posicionamiento
- **Marca:** M4Violin (*por Miguel Valdés*).
- **Categoría:** Servicios musicales de alto nivel para bodas, galas y eventos corporativos en Ciudad del Carmen, Campeche (radio de 10 km).
- **Personalidad Visual:** Editorial europeo, lujo silencioso (*quiet luxury*), alta relojería / casa parisina combinada con precisión interactiva estilo Apple.
- **Idioma:** 100% Español de México, tono seguro, refinado, hospitalario y directo (sin exageraciones publicitarias ni clichés).

## 2. Reglas Anti-Slop (Síntesis obligatoria de nuestras 4 Skills)
Estas reglas provienen de `impeccable`, `ui-ux-pro-max`, `design-taste-frontend` y `antigravity-design-expert` y son **NO NEGOCIABLES**:
1. **Cero `#000000` puro y cero `#FFFFFF` clínico** en fondos principales. Siempre usar neutros cálidos y profundos.
2. **Cero emojis en la interfaz** (botones, encabezados, etiquetas o badges). Usar exclusivamente **Phosphor Icons** (`@phosphor-icons/web`) en peso `ph-thin` o `ph-light` para simular grabado fino.
3. **Cero tarjetas anidadas dentro de tarjetas** y cero grillas genéricas de 3 columnas idénticas y aburridas. Usar asimetría intencional, espacio negativo generoso y jerarquía clara.
4. **Cero tipografías genéricas por defecto** (prohibido Inter sola, Roboto, Arial o combinaciones sin contraste editorial).
5. **Cero animaciones gratuitas o rebotes infantiles:** Toda animación debe cumplir una función cognitiva (guiar la mirada, explicar jerarquía o responder al tacto).
6. **Accesibilidad real:** Contraste mínimo WCAG AA (≥ 4.5:1 en texto cuerpo, ≥ 3:1 en titulares grandes) en ambos temas (Día y Noche), foco visible con `:focus-visible`, y soporte estricto para `@media (prefers-reduced-motion: reduce)`.
7. **Mobile-first real:** Usar `100svh` (nunca `100vh` crudo) en héroes; mantener el scroll nativo del sistema operativo en pantallas táctiles (Lenis solo activo en escritorio con `matchMedia('(pointer: fine)')`); nunca ocultar permanentemente la barra de navegación al hacer scroll.

## 3. Sistema Dual de Temas (`[data-theme="day"]` y `[data-theme="night"]`)
El sitio detecta automáticamente la hora local del usuario al cargar (06:00–18:59 → `day`, 19:00–05:59 → `night`), permite cambio manual con persistencia en `localStorage` y usa la **View Transitions API** para expandir el nuevo tema en una onda circular desde las coordenadas `(x, y)` del clic (con degradación elegante a `transition` suave si el navegador no la soporta).

### Paleta Día — "Champagne & Luz" (`[data-theme="day"]`)
- `--bg-canvas`: `#F7F3EC` (Marfil Alabastro Cálido)
- `--bg-surface`: `#EFE8DC` (Champagne Seda)
- `--bg-surface-elevated`: `#FAF7F2` (Porcelana Cálida)
- `--text-primary`: `#1E1815` (Espresso Profundo)
- `--text-secondary`: `#5C5048` (Taupe Editorial)
- `--text-muted`: `#82746A` (Piedra Cálida)
- `--accent-primary`: `#9A7432` (Oro Viejo Bruñido — contraste AA sobre marfil)
- `--accent-secondary`: `#6E1E2B` (Borgoña Sutil)
- `--border-subtle`: `rgba(30, 24, 21, 0.10)`
- `--border-strong`: `rgba(154, 116, 50, 0.34)`
- `--glass-bg`: `rgba(247, 243, 236, 0.62)`
- `--glass-border`: `rgba(30, 24, 21, 0.11)`
- `--glass-specular`: `inset 0 1px 0 rgba(255, 255, 255, 0.80)`
- `--ambient-glow`: `rgba(154, 116, 50, 0.12)`
- `--spotlight-color`: `rgba(154, 116, 50, 0.45)`

### Paleta Noche — "Obsidiana & Borgoña" (`[data-theme="night"]`)
- `--bg-canvas`: `#0D0A0B` (Obsidiana Cálida — nunca `#000000`)
- `--bg-surface`: `#161012` (Ébano Vino)
- `--bg-surface-elevated`: `#1F1619` (Terciopelo Oscuro)
- `--text-primary`: `#F5EFE6` (Marfil Lunático)
- `--text-secondary`: `#B8ACA2` (Plata Cálida)
- `--text-muted`: `#8A7E75` (Ceniza Cálida)
- `--accent-primary`: `#D6B46C` (Oro Champagne Luminoso)
- `--accent-secondary`: `#8C2135` (Borgoña Gala)
- `--border-subtle`: `rgba(245, 239, 230, 0.10)`
- `--border-strong`: `rgba(214, 180, 108, 0.36)`
- `--glass-bg`: `rgba(22, 16, 18, 0.58)`
- `--glass-border`: `rgba(214, 180, 108, 0.18)`
- `--glass-specular`: `inset 0 1px 0 rgba(255, 245, 225, 0.18)`
- `--ambient-glow`: `rgba(140, 33, 53, 0.22)`
- `--spotlight-color`: `rgba(214, 180, 108, 0.55)`

## 4. Física de Materiales: "Liquid Glass" Real
Toda superficie translúcida (`.liquid-glass`) debe combinar obligatoriamente:
1. `background: var(--glass-bg);`
2. `backdrop-filter: blur(22px) saturate(170%); -webkit-backdrop-filter: blur(22px) saturate(170%);`
3. `border: 1px solid var(--glass-border);`
4. `box-shadow: var(--glass-specular), 0 14px 36px rgba(10, 6, 8, 0.14);`

## 5. Gramática de Movimiento ("Rubato" & Animación Cognitiva)
- **Firma de aceleración única:** `--ease-rubato: cubic-bezier(0.22, 1, 0.36, 1)` (equivalente a `power4.out` en GSAP). Impulso sedoso, frenado silencioso como un arco de violín.
- **Duraciones:** Micro-interacciones `240ms–360ms`; transiciones de sección `750ms–1100ms`; onda de tema `650ms`.
- **Firmas exclusivas de marca (se implementarán progresivamente en Sesiones 2–5):**
  1. *Las 4 Cuerdas Vivas (`Sol · Re · La · Mi`)*: 4 líneas doradas de `1px` con `GSAP DrawSVG` + vibración elástica *pizzicato* al cruce del puntero.
  2. *Temperatura de luz ambiental*: halo radial sutil que transiciona de tono cálido (ceremonia) a borgoña íntimo (gala nocturna) con el scroll.
  3. *Spotlight metálico de borde (`1px`)*: brillo fino siguiendo `--mx`/`--my` en escritorio sobre tarjetas interactivas.
  4. *Latido guía hacia WhatsApp*: contador tipo odómetro + destello dorado al agregar canciones.
  5. *Cuerda de progreso superior*: línea de `2px` en oro champagne en el borde superior.

## 6. Arquitectura de Software (RUP & Reutilización)
- **Stack:** Vite 8 (MPA: `index.html` + `live/index.html`), Tailwind CSS v4 (`@tailwindcss/vite`), Vanilla JS modular (ESM), GSAP 3.13+, Lenis, Phosphor Icons.
- **Separación de Datos:** Ningún texto comercial, precio, número de WhatsApp o paquete va "hardcodeado" en el HTML cuando pueda leerse de `public/data/site.config.json` o `public/data/repertorio.json`.
- **Restricción de Alcance por Sesión:** Cada sesión RUP implementa únicamente sus archivos asignados sin adelantarse a secciones futuras.

## 7. Decisiones Bloqueadas (Hito LCO — Fase 1 Cerrada)
- **Tipografía Oficial Definitiva:** `05 · Atelier Editorial`
  - `--font-display`: `'Fraunces', Georgia, serif` (pesos 300, 400, 500 + cursiva 400).
  - `--font-body`: `'Instrument Sans', system-ui, sans-serif` (pesos 400, 500, 600).
- **Laboratorio Tipográfico:** Retirado a partir de la Sesión 2 (ya cumplió su función).
- **Protección de Código Validado:** La lógica actual de onda circular (`View Transitions API`) en `src/js/theme.js` y sus reglas `::view-transition-*` en `src/styles/main.css` ya están probadas en móvil y escritorio. **NO sobrescribir ni alterar** su cálculo de radio ni su animación.

## 8. Vidrio Óptico Real ("Optical Liquid Glass" — Sesión 4 v2)
- Los elementos flotantes principales (cápsula de la barra superior y botón flotante `"Cotizar evento"` / `"Tu programa"`) deben replicar la física óptica de **iOS 26 Liquid Glass**:
  - **En Chromium (Chrome / Brave / Edge):** `backdrop-filter: url(#liquid-glass-...)` usando un filtro SVG con `<feGaussianBlur>` (difuminado profundo que bloquea la lectura del texto trasero) + `<feDisplacementMap>` alimentado por un mapa de desplazamiento de bisel convexo generado dinámicamente en `<canvas>` al tamaño exacto del elemento (`ResizeObserver`) + `<feColorMatrix type="saturate">` para enriquecer los reflejos del fondo.
  - **Borde especular (Rim Light):** Brillo fino direccional en el contorno exterior e interior (`inset 0 1px 1px`, `inset 0 -1px 1px`) más un tinte translúcido calibrado que garantiza contraste WCAG AA en Día y Noche sin verse jamás como un color plano sólido.
  - **Fallback Safari / Firefox:** Detección automática para degradar a `backdrop-filter: blur(28px) saturate(210%)` + tinte translúcido denso y borde especular.
  - **Cero `backdrop-filter` anidados** dentro de hijos de un contenedor que ya usa vidrio óptico.

## 9. Sobriedad Editorial Anti-IA (Sesión 5)
Para preservar una dirección de arte genuinamente humana, sobria y de atelier europeo —libre de los patrones repetitivos de plantillas generadas por IA—, rigen las siguientes reglas permanentes:
1. **Cero micro-etiquetas (*eyebrows*) en mayúsculas sobre titulares principales:** Ningún `<h1>`, `<h2>` o `<h3>` de sección lleva cejas descriptivas en mayúsculas encima (eliminados patrones tipo `CIUDAD DEL CARMEN · VIOLÍN DE CONCIERTO`, `REPERTORIO EN VIVO` o `GALERÍA EN VIVO`). El titular en `Fraunces` entra directo con autoridad propia.
2. **Cero subtextos explicativos de relleno bajo titulares:** Cuando la pieza visual o la interfaz interactiva se explica por sí misma (buscador de repertorio, abanico fotográfico, carrusel de videos en vivo, paquetes o preguntas frecuentes), se omiten párrafos introductorios obvios y contadores decorativos innecesarios.
3. **Cero ornamentos superfluos junto a datos reales:** Las cifras de trayectoria (`+200 eventos`), los títulos de obras del repertorio y las opciones de paquetes se presentan limpios, sin estrellas decorativas (`ph-sparkle`), sin puntos dorados pegados al final de cada canción y sin tarjetas anidadas dentro de tarjetas.