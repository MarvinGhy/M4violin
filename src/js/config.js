/**
 * M4 Violin — Site Configuration Loader
 * Single source of truth loader for /data/site.config.json with in-memory cache.
 */

const CONFIG_URL = '/data/site.config.json';

let cachedConfig = null;
let inflightRequest = null;

/**
 * Loads site.config.json with memory caching and concurrent request deduplication.
 * @param {{ force?: boolean }} [options]
 * @returns {Promise<Record<string, any>>}
 */
export async function loadSiteConfig({ force = false } = {}) {
  if (cachedConfig && !force) {
    return cachedConfig;
  }

  if (inflightRequest && !force) {
    return inflightRequest;
  }

  inflightRequest = fetch(CONFIG_URL, {
    headers: { Accept: 'application/json' },
  })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(
          `No se pudo cargar la configuración (${response.status} ${response.statusText}).`
        );
      }
      const data = await response.json();
      if (!data || typeof data !== 'object') {
        throw new Error('El archivo site.config.json no contiene un objeto JSON válido.');
      }
      cachedConfig = data;
      return cachedConfig;
    })
    .catch((error) => {
      console.error('[M4 Config] Error al cargar site.config.json:', error);
      throw error;
    })
    .finally(() => {
      inflightRequest = null;
    });

  return inflightRequest;
}

/**
 * Returns the cached config synchronously if already loaded, otherwise null.
 * @returns {Record<string, any> | null}
 */
export function getCachedSiteConfig() {
  return cachedConfig;
}
