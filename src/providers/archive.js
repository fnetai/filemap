/**
 * Archive Provider - Extracts archive files using native shell commands
 * Supports ZIP, TAR, TAR.GZ formats across platforms (Windows, macOS, Linux)
 * Zero dependencies - uses OS native tools
 */

import { exec } from 'node:child_process';
import { promisify } from 'node:util';
import { platform } from 'node:os';
import path from 'node:path';
import { promises as fs } from 'node:fs';

const execAsync = promisify(exec);

/**
 * Extracts archive files using native shell commands.
 * Performance optimized with zero npm dependencies.
 *
 * @param {string} source - Absolute path to archive file
 * @param {Object} options - Provider options (unused, for consistency with other providers)
 * @returns {Promise<Array>} Array of extracted file data objects
 */
export async function archiveProvider(source, options) {
  const absolutePath = path.resolve(source);
  const isWindows = platform() === 'win32';
  const ext = absolutePath.toLowerCase();

  // Create temporary extraction directory
  const tempDir = path.join(path.dirname(absolutePath), `.extract-${Date.now()}`);
  await fs.mkdir(tempDir, { recursive: true });

  try {
    if (ext.endsWith('.zip')) {
      await extractZip(absolutePath, tempDir, isWindows);
    } else if (ext.endsWith('.tar.gz') || ext.endsWith('.tgz')) {
      await extractTarGz(absolutePath, tempDir, isWindows);
    } else if (ext.endsWith('.tar')) {
      await extractTar(absolutePath, tempDir, isWindows);
    } else {
      throw new Error(`Unsupported archive format: ${path.basename(absolutePath)}`);
    }

    // Get list of extracted files
    const files = await getExtractedFiles(tempDir);

    // Clean up temp directory
    await fs.rm(tempDir, { recursive: true, force: true });

    return files;
  } catch (error) {
    // Clean up temp directory on error
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
    throw new Error(`Failed to extract archive ${path.basename(absolutePath)}: ${error.message}`);
  }
}

/**
 * Extract ZIP file using native commands
 */
async function extractZip(source, targetDir, isWindows) {
  if (isWindows) {
    // PowerShell Expand-Archive (Windows 10+)
    const cmd = `powershell -Command "Expand-Archive -Path '${source}' -DestinationPath '${targetDir}' -Force"`;
    await execAsync(cmd);
  } else {
    // unzip command (macOS/Linux)
    const cmd = `unzip -q -o "${source}" -d "${targetDir}"`;
    await execAsync(cmd);
  }
}

/**
 * Extract TAR.GZ file using native tar command
 */
async function extractTarGz(source, targetDir, isWindows) {
  // tar is available on Windows 10+ and all Unix systems
  const cmd = `tar -xzf "${source}" -C "${targetDir}"`;
  await execAsync(cmd);
}

/**
 * Extract TAR file using native tar command
 */
async function extractTar(source, targetDir, isWindows) {
  // tar is available on Windows 10+ and all Unix systems
  const cmd = `tar -xf "${source}" -C "${targetDir}"`;
  await execAsync(cmd);
}

/**
 * Recursively get all extracted files
 */
async function getExtractedFiles(dir, baseDir = dir) {
  const files = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relativePath = path.relative(baseDir, fullPath);

    if (entry.isDirectory()) {
      // Recursively get files from subdirectories
      const subFiles = await getExtractedFiles(fullPath, baseDir);
      files.push(...subFiles);
    } else {
      // Read file content
      const content = await fs.readFile(fullPath, 'utf-8');
      files.push({
        name: relativePath,
        content: content,
        path: fullPath,
        isDir: false
      });
    }
  }

  return files;
}

