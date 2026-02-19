import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const isWindows = os.platform() === 'win32';

/**
 * Ensures the directory for a given file path exists.
 * If the path itself is a directory, creates that directory.
 * 
 * @param {string} filePath - Path to file or directory
 * @returns {Promise<void>}
 */
export async function ensureDir(filePath) {
  // If the path ends with a separator, it's a directory
  if (filePath.endsWith(path.sep)) {
    await fs.mkdir(filePath, { recursive: true });
  } else {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
  }
}

/**
 * Recursively copies a directory and its contents.
 * Uses fs.cp which is available in Node.js 16.7.0+
 * 
 * @param {string} source - Source directory path
 * @param {string} target - Target directory path
 * @returns {Promise<void>}
 */
export async function copyDirectoryRecursive(source, target) {
  await fs.cp(source, target, { recursive: true, force: true });
}

/**
 * Creates a symbolic link if it doesn't already exist.
 * Handles platform-specific symlink behavior.
 * Properly handles transitions between symlinks and regular files/directories.
 * 
 * @param {string} targetPath - Path where symlink will be created
 * @param {string} sourcePath - Path that symlink will point to
 * @param {string} type - Type of symlink ('file' or 'dir')
 * @returns {Promise<void>}
 */
export async function createSymlink(targetPath, sourcePath, type) {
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
}

