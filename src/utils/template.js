/**
 * Dynamically loads the requested template engine and processes content.
 * 
 * @param {string} engine - Template engine name (njk, nunjucks, hbr, handlebars)
 * @param {string} content - Content to render
 * @param {Object} context - Template context variables
 * @returns {Promise<string>} Rendered content
 * @throws {Error} If template engine is unsupported
 */
export async function renderTemplate(engine, content, context) {
  if (!context) return content;

  if (engine === 'njk' || engine === 'nunjucks') {
    const { default: nunjucks } = await import('nunjucks');
    const compiled = nunjucks.compile(content);
    return compiled.render(context);
  }
  if (engine === 'hbr' || engine === 'handlebars') {
    const { default: Handlebars } = await import('handlebars');
    const compiled = Handlebars.compile(content);
    return compiled(context);
  }

  throw new Error(`Unsupported template engine: ${engine}`);
}

