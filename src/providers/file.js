import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Reads local files or directories. Supports symlink creation and recursive directory traversal.
 * Performance optimized to avoid reading file content when not needed.
 * 
 * @param {string} source - Absolute path to file or directory
 * @param {Object} options - Provider options
 * @param {boolean} [options.symlink] - Create symlink instead of copying
 * @param {Object} [options.context] - Template context for rendering
 * @param {string} [options.engine] - Template engine (njk, nunjucks, hbr, handlebars)
 * @returns {Promise<Array>} Array of file data objects
 */
export async function fileProvider(source, options) {
  const absolutePath = path.resolve(source);
  const stat = await fs.stat(absolutePath);

  // Handle symlink case - no change needed
  if (options?.symlink) {
    return [{
      name: path.basename(absolutePath),
      path: absolutePath,
      isSymlink: true,
      isDir: stat.isDirectory()
    }];
  }

  // Check if templating is active
  const isTemplatingActive = options?.context && Object.keys(options?.context || {}).length > 0 && options?.engine;

  // For directories
  if (stat.isDirectory()) {
    // If templating is active, recursively traverse and return files with relative names and content
    if (isTemplatingActive) {
      const walk = async (dir, base) => {
        const entries = await fs.readdir(dir);
        const collected = [];
        for (const entry of entries) {
          const fullPath = path.join(dir, entry);
          const relName = path.join(base, entry);
          const st = await fs.stat(fullPath);
          if (st.isDirectory()) {
            const nested = await walk(fullPath, relName);
            collected.push(...nested);
          } else {
            try {
              const content = await fs.readFile(fullPath, 'utf8');
              collected.push({ name: relName, content });
            } catch (err) {
              collected.push({ name: relName, content: `[Binary file: ${entry}]` });
            }
          }
        }
        return collected;
      };
      return await walk(absolutePath, '');
    }

    // If templating is not active, list immediate children with directCopy flags
    const files = await fs.readdir(absolutePath);
    const result = [];

    for (const file of files) {
      const filePath = path.join(absolutePath, file);
      const fileStat = await fs.stat(filePath);

      if (fileStat.isDirectory()) {
        // For directories, add them as directory entries
        result.push({
          name: file,
          path: filePath,
          isSymlink: false,
          isDir: true,
          // Flag for direct copy if templating is not active
          directCopy: true
        });
      } else {
        // If templating is not active, don't read content
        result.push({
          name: file,
          path: filePath,
          isSymlink: false,
          isDir: false,
          // Flag to indicate direct copy is possible
          directCopy: true
        });
      }
    }

    return result;
  }

  // For single files
  if (!isTemplatingActive) {
    // If templating is not active, don't read content
    return [{
      name: path.basename(absolutePath),
      path: absolutePath,
      isSymlink: false,
      isDir: false,
      directCopy: true
    }];
  }

  // Only read content when templating is active
  return [{ name: path.basename(absolutePath), content: await fs.readFile(absolutePath, 'utf8') }];
}

