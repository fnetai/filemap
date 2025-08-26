import { promises as fs } from 'node:fs';
import path from 'node:path';
import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import * as fsSync from 'node:fs';
import os from 'node:os';

const execAsync = promisify(exec);
const isWindows = os.platform() === 'win32';

/**
 * Ensures the directory for a given file path exists.
 * If the path itself is a directory, creates that directory.
 */
const ensureDir = async (filePath) => {
  // If the path ends with a separator, it's a directory
  if (filePath.endsWith(path.sep)) {
    await fs.mkdir(filePath, { recursive: true });
  } else {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
  }
};

/**
 * Recursively copies a directory and its contents.
 * Uses fs.cp which is available in Node.js 16.7.0+
 */
const copyDirectoryRecursive = async (source, target) => {
  await fs.cp(source, target, { recursive: true, force: true });
};

/**
 * Creates a symbolic link if it doesn't already exist.
 * Handles platform-specific symlink behavior.
 * Properly handles transitions between symlinks and regular files/directories.
 */
const createSymlink = async (targetPath, sourcePath, type) => {
  try {
    // Check if target already exists
    const existingTarget = await fs.stat(targetPath).catch(() => null);

    if (existingTarget) {
      // Check if it's a symlink
      const isSymlink = await fs.lstat(targetPath).then(stats => stats.isSymbolicLink()).catch(() => false);

      if (isSymlink) {
        // It's a symlink, check if it points to the same source
        const existingLink = await fs.readlink(targetPath).catch(() => null);
        if (existingLink === sourcePath) {
          return;
        }

        // Symlink points to a different source, remove it
        await fs.unlink(targetPath);
      } else {
        // It's a regular file or directory, remove it to create a symlink
        if (existingTarget.isDirectory()) {
          // Remove directory recursively
          await fs.rm(targetPath, { recursive: true, force: true });
        } else {
          // Remove file
          await fs.unlink(targetPath);
        }
      }
    }

    // Create the symlink
    // On Windows, use junction for directory symlinks to avoid permission issues
    if (isWindows && type === 'dir') {
      await fs.symlink(sourcePath, targetPath, 'junction');
    } else if (isWindows && type === 'file') {
      // Explicitly set 'file' on Windows for file symlinks
      await fs.symlink(sourcePath, targetPath, 'file');
    } else {
      // For files on non-Windows platforms, use regular symlinks with explicit type
      await fs.symlink(sourcePath, targetPath, type);
    }
  } catch (error) {
    console.error(`Error creating symlink: ${error.message}`);
    // On Windows, suggest running with admin privileges if permission denied
    if (isWindows && error.code === 'EPERM') {
      console.error('On Windows, creating symlinks may require administrator privileges.');
    }
  }
};

/**
 * Reads local files or directories. Supports symlink creation and recursive directory traversal.
 * Performance optimized to avoid reading file content when not needed.
 */
const fileProvider = async (source, options) => {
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
};

/**
 * Fetches content from an HTTP/HTTPS URL using built-in fetch.
 */
const httpProvider = async (source, options) => {
  const headers = options?.headers || {};
  const url = /^(http|https):\/\//.test(source) ? source : `http://${source}`;
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`Failed to fetch ${url}`);
  const urlPath = new URL(url).pathname;
  const name = path.basename(urlPath) || 'index.html';
  return [{ name, content: await response.text() }];
};

/**
 * Fetches content from an AWS S3 bucket using dynamic import.
 */
const awsProvider = async (source, options) => {
  const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
  const { region = 'us-east-1', accessKeyId, secretAccessKey } = options || {};

  const [bucket, ...filePathParts] = source.split('/');
  const filePath = filePathParts.join('/');

  const client = new S3Client({ region, credentials: { accessKeyId, secretAccessKey } });
  const command = new GetObjectCommand({ Bucket: bucket, Key: filePath });
  const response = await client.send(command);

  return [{ name: path.basename(filePath), content: await response.Body.transformToString() }];
};

/**
 * Fetches content from Google Cloud Storage using dynamic import.
 */
const gcloudProvider = async (source, options) => {
  const { Storage } = await import('@google-cloud/storage');
  const { projectId, keyFilename } = options || {};

  const [bucket, ...filePathParts] = source.split('/');
  const filePath = filePathParts.join('/');

  const storage = new Storage({ projectId, keyFilename });
  const file = storage.bucket(bucket).file(filePath);
  const [content] = await file.download();

  return [{ name: path.basename(filePath), content: content.toString() }];
};

/**
 * Returns text content as-is.
 * Options can include a filename property to override the default name.
 */
const textProvider = async (source, options) => [{
  name: options?.filename || 'text.txt',
  content: source
}];

/**
 * Parses JSON content.
 * Options can include a filename property to override the default name.
 */
const jsonProvider = async (source, options) => [{
  name: options?.filename || 'data.json',
  content: JSON.stringify(JSON.parse(source), null, 2)
}];

/**
 * Platform-independent recursive directory removal
 * Uses fs.rm which is available in Node.js 14.14.0+
 */
const removeDirectory = async (dirPath) => {
  await fs.rm(dirPath, { recursive: true, force: true });
};

/**
 * Clones a git repository and returns its files.
 * Options can include:
 * - branch: The branch to clone (default: main)
 * - depth: The depth of the clone (default: 1)
 * - submodules: Whether to clone submodules (default: false)
 * - path: Specific path within the repository to clone
 */
const gitProvider = async (source, options) => {
  // Create a temporary directory for the clone
  const tempDir = path.join(process.cwd(), '.git-temp', Date.now().toString());
  await fs.mkdir(tempDir, { recursive: true });

  try {
    // Ensure the source URL is properly formatted
    // If the URL starts with git://, remove it
    const repoUrl = source.replace(/^git:\/\//, '');

    // Build git clone command with optional branch and depth
    const args = ['clone'];
    if (options?.branch) {
      args.push('-b', options.branch);
    }
    if (options?.depth) {
      args.push(`--depth=${options.depth}`);
    }
    args.push(repoUrl, tempDir);
    const cloneCmd = `git ${args.map(a => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;

    // Execute the git clone command
    await execAsync(cloneCmd);

    // Initialize submodules if requested
    if (options?.submodules) {
      await execAsync(`git -C "${tempDir}" submodule update --init --recursive`);
    }

    // Get the path option if provided
    const subPath = options?.path || '';

    // Determine the path to read files from
    const sourcePath = subPath ? path.join(tempDir, subPath) : tempDir;
    const stat = await fs.stat(sourcePath);

    if (stat.isDirectory()) {
      // Read all files from the directory
      const files = await fs.readdir(sourcePath);
      const result = [];

      for (const file of files) {
        // Skip .git directory
        if (file === '.git') continue;

        const filePath = path.join(sourcePath, file);
        const fileStat = await fs.stat(filePath);

        if (fileStat.isDirectory()) {
          result.push({
            name: file,
            path: filePath,
            isSymlink: false,
            isDir: true,
            // Add directCopy flag for performance optimization
            directCopy: true
          });
        } else {
          try {
            // Try to read as text
            const content = await fs.readFile(filePath, 'utf8');
            result.push({
              name: file,
              content
            });
          } catch (err) {
            // If it's not a text file, just return the name
            result.push({
              name: file,
              content: `[Binary file: ${file}]`
            });
          }
        }
      }

      // Clean up the temporary directory using platform-independent method
      await removeDirectory(tempDir);

      return result;
    } else {
      try {
        // Read a single file
        const content = await fs.readFile(sourcePath, 'utf8');

        // Clean up the temporary directory using platform-independent method
        await removeDirectory(tempDir);

        return [{ name: path.basename(sourcePath), content }];
      } catch (err) {
        // If it's not a text file, just return the name

        // Clean up the temporary directory using platform-independent method
        await removeDirectory(tempDir);

        return [{
          name: path.basename(sourcePath),
          content: `[Binary file: ${path.basename(sourcePath)}]`
        }];
      }
    }
  } catch (error) {
    // Clean up the temporary directory in case of error
    try {
      await removeDirectory(tempDir);
    } catch (cleanupError) {
      // Silently ignore cleanup errors
    }

    throw new Error(`Git provider error: ${error.message}`);
  }
};

/**
 * Dynamically loads the requested template engine and processes content.
 */
const renderTemplate = async (engine, content, context) => {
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
};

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
      aws: awsProvider,
      gcloud: gcloudProvider,
      text: textProvider,
      json: jsonProvider,
      git: gitProvider,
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
        if (providerName === 'text' || providerName === 'git') {
          // For text and git providers, extract everything after the protocol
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
            await removeDirectory(targetPath);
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
              await removeDirectory(targetPath);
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