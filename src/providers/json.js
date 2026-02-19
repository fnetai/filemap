/**
 * Parses JSON content and formats it.
 * 
 * @param {string} source - JSON string to parse
 * @param {Object} options - Provider options
 * @param {string} [options.filename='data.json'] - Filename to use for the JSON content
 * @returns {Promise<Array>} Array with single file data object
 */
export async function jsonProvider(source, options) {
  return [{
    name: options?.filename || 'data.json',
    content: JSON.stringify(JSON.parse(source), null, 2)
  }];
}

