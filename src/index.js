// Import core modules
import { promises as fs } from 'node:fs';
import path from 'node:path';
import * as fsSync from 'node:fs';

// Import provider modules
import { fileProvider, httpProvider, textProvider, jsonProvider, archiveProvider } from './providers/index.js';

// Import utility modules
import { ensureDir, copyDirectoryRecursive, createSymlink } from './utils/fs.js';
import { renderTemplate } from './utils/template.js';

/**
 * Maps and processes files from various sources into the target directory.
 * @param {Object} options - Configuration options
 * @param {string} options.target - Target directory path
 * @param {Array} options.sources - Array of source configurations
 * @param {string} [options.output='file'] - Output format ('file', 'stdout', or 'json')
 * @param {Object} [options.provider={}] - Provider configurations
 * @param {string} [options.wdir] - Working directory for relative paths
 */
export default async ({ target, sources, output = 'file', provider = {}, wdir }) => {
  try {
    // Resolve target path relative to working directory if provided
    const resolvedTarget = wdir ? path.resolve(wdir, target) : path.resolve(target);
    await fs.mkdir(resolvedTarget, { recursive: true });

    const providers = {
      file: fileProvider,
      http: httpProvider,
      https: httpProvider,
      text: textProvider,
      json: jsonProvider,
      archive: archiveProvider,
    };

    let results = [];

    for (const { source, target: targetName, context, engine = 'njk', symlink = false, provider: customProvider } of sources) {
      let providerName = 'file', remainingPart = source;

      // Check if provider is explicitly defined
      if (customProvider) {
        if (typeof customProvider === 'string') {
          // Provider is a string like "text" or "git"
          providerName = customProvider;

          // Resolve filesystem paths only for the file provider
          if (providerName === 'file' && !path.isAbsolute(remainingPart)) {
            remainingPart = wdir ? path.resolve(wdir, remainingPart) : path.resolve(remainingPart);
          }
        } else if (typeof customProvider === 'object' && customProvider.name) {
          // Provider is an object with a name property
          providerName = customProvider.name;

          // Resolve filesystem paths only for the file provider
          if (providerName === 'file' && !path.isAbsolute(remainingPart)) {
            remainingPart = wdir ? path.resolve(wdir, remainingPart) : path.resolve(remainingPart);
          }
        }
      }
      // Otherwise check for protocol in source
      else if (source.includes('://')) {
        const protocolSeparatorIndex = source.indexOf('://');
        providerName = source.substring(0, protocolSeparatorIndex);

        // Special handling for different providers
        if (providerName === 'text') {
          // For text provider, extract everything after the protocol
          remainingPart = source.substring(protocolSeparatorIndex + 3);
        } else if (providerName === 'http' || providerName === 'https') {
          // Preserve full URL including scheme for HTTP(S)
          remainingPart = source;
        } else {
          // For other providers, just extract everything after the protocol without path resolution
          remainingPart = source.substring(protocolSeparatorIndex + 3);
        }
      } else {
        // Default to file provider for plain paths
        providerName = 'file';
        remainingPart = wdir ? path.resolve(wdir, remainingPart) : path.resolve(remainingPart);
      }

      if (!providers[providerName]) throw new Error(`Unsupported provider: ${providerName}`);

      // Handle different types of customProvider
      let options = {
        ...provider[providerName],
        symlink,
        // Pass context and engine to provider for templating check
        context,
        engine
      };

      // Add custom provider options
      if (typeof customProvider === 'object') {
        if (customProvider.name) {
          // If provider has a name property, exclude it from options
          const { name, ...rest } = customProvider;
          Object.assign(options, rest);
        } else {
          // Otherwise use all properties
          Object.assign(options, customProvider);
        }
      }

      let fileDataList = await providers[providerName](remainingPart, options);

      for (const fileData of fileDataList) {
        // For text provider, use targetName directly if available
        let finalName;
        if (providerName === 'text' && targetName) {
          finalName = targetName;
        } else {
          // Check if source is a single file and target is specified
          const isSourceSingleFile = !fileData.isDir && fileDataList.length === 1;

          if (isSourceSingleFile && targetName) {
            // Heuristic: decide whether targetName represents a filename override or a folder
            const looksLikeDir = /[\\\/]$/.test(targetName);
            const targetAbs = path.join(resolvedTarget, targetName);
            const targetStat = await fs.stat(targetAbs).catch(() => null);
            const isExistingDir = !!(targetStat && targetStat.isDirectory());
            const isExistingFile = !!(targetStat && targetStat.isFile());
            const hasExtension = path.extname(targetName) !== '';

            if (looksLikeDir || isExistingDir) {
              // Treat as folder: place the file inside
              finalName = path.join(targetName, fileData.name);
            } else if (hasExtension || isExistingFile) {
              // Treat as explicit filename override
              finalName = targetName;
            } else {
              // Default: treat as folder
              finalName = path.join(targetName, fileData.name);
            }
          } else {
            // Otherwise, join target and filename
            finalName = targetName ? path.join(targetName, fileData.name) : fileData.name;
          }
        }
        let targetPath = path.join(resolvedTarget, finalName);

        if (symlink && fileData.isSymlink) {
          // Create parent directory for the symlink
          const parentDir = path.dirname(targetPath);
          await fs.mkdir(parentDir, { recursive: true });

          // Create the symlink
          const symlinkType = fileData.isDir ? 'dir' : 'file';
          await createSymlink(targetPath, fileData.path, symlinkType);
        } else if (fileData.isDir) {
          // Check if target exists and is a symlink
          const targetExists = await fs.stat(targetPath).catch(() => null);
          const isTargetSymlink = targetExists && await fs.lstat(targetPath).then(stats => stats.isSymbolicLink()).catch(() => false);

          if (isTargetSymlink) {
            // Target exists as a symlink but we need a regular directory now
            await fs.unlink(targetPath);
          } else if (targetExists && targetExists.isFile()) {
            // Target exists as a regular file, remove it to allow directory creation/copy
            await fs.unlink(targetPath);
          }

          if (fileData.directCopy && output === 'file') {
            // Performance optimization: Direct recursive directory copy
            try {
              // Use fsSync.cpSync for synchronous directory copy (Node.js 16.7.0+)
              fsSync.cpSync(fileData.path, targetPath, { recursive: true, force: true });
            } catch (err) {
              console.error(`Error copying directory: ${err.message}`);
              // Fallback to asynchronous copy
              await copyDirectoryRecursive(fileData.path, targetPath);
            }
          } else {
            // If it's a directory and templating is active, we will process files recursively.
            await fs.mkdir(targetPath, { recursive: true });
          }
        } else if (fileData.directCopy && output === 'file') {
          // Check if target exists and is a symlink
          const targetExists = await fs.stat(targetPath).catch(() => null);
          const isTargetSymlink = targetExists && await fs.lstat(targetPath).then(stats => stats.isSymbolicLink()).catch(() => false);

          if (isTargetSymlink) {
            // Target exists as a symlink but we need a regular file now
            await fs.unlink(targetPath);
          } else if (targetExists && targetExists.isDirectory()) {
            // Target exists as a directory, remove it to allow file creation
            await fs.rm(targetPath, { recursive: true, force: true });
          }

          // Performance optimization: Direct file copy without reading content
          await ensureDir(targetPath);
          await fs.copyFile(fileData.path, targetPath);
        } else {
          // Check if templating is active (context exists and engine is specified)
          const isTemplatingActive = context && Object.keys(context).length > 0 && engine;

          // If templating is active, process content through template engine
          let fileContent;
          if (isTemplatingActive) {
            fileContent = await renderTemplate(engine, fileData.content, context);
          } else {
            // Otherwise, use content as-is
            fileContent = fileData.content;
          }

          if (output === 'file') {
            // Check if target exists and is a symlink
            const targetExists = await fs.stat(targetPath).catch(() => null);
            const isTargetSymlink = targetExists && await fs.lstat(targetPath).then(stats => stats.isSymbolicLink()).catch(() => false);

            if (isTargetSymlink) {
              // Target exists as a symlink but we need a regular file now
              await fs.unlink(targetPath);
            } else if (targetExists && targetExists.isDirectory()) {
              // Target exists as a directory; remove it to allow file creation
              await fs.rm(targetPath, { recursive: true, force: true });
            }

            await ensureDir(targetPath);
            await fs.writeFile(targetPath, fileContent, 'utf8');
          } else if (output === 'stdout') {
            // For stdout output, we need to print the content
            console.log(`\n--- ${finalName} ---\n${fileContent}\n`);
          } else if (output === 'json') {
            results.push({ file: finalName, content: fileContent });
          }
        }
      }
    }

    if (output === 'json') {
      // For JSON output, we need to print the results
      console.log(JSON.stringify(results, null, 2));
    }

    // Success message is not needed in production
  } catch (error) {
    console.error(`Error: ${error.message}`);
  }
};