import path from 'node:path';

/**
 * Fetches content from an HTTP/HTTPS URL using built-in fetch.
 * 
 * @param {string} source - URL to fetch from
 * @param {Object} options - Provider options
 * @param {Object} [options.headers] - HTTP headers to include in request
 * @returns {Promise<Array>} Array with single file data object
 */
export async function httpProvider(source, options) {
  const headers = options?.headers || {};
  const url = /^(http|https):\/\//.test(source) ? source : `http://${source}`;
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Failed to fetch ${url}`);
  const urlPath = new URL(url).pathname;
  const name = path.basename(urlPath) || 'index.html';
  return [{ name, content: await response.text() }];
}

