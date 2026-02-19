/**
 * Returns text content as-is.
 * 
 * @param {string} source - Text content to use
 * @param {Object} options - Provider options
 * @param {string} [options.filename='text.txt'] - Filename to use for the text content
 * @returns {Promise<Array>} Array with single file data object
 */
export async function textProvider(source, options) {
  return [{
    name: options?.filename || 'text.txt',
    content: source
  }];
}

