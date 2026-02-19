# @fnet/filemap Developer Guide

## Overview

`@fnet/filemap` is a powerful file mapping and management tool that collects files from various sources and maps them to a target directory. Perfect for build processes, deployment pipelines, and configuration management.

### Key Features

- 🗂️ **Multiple Providers**: Local files, HTTP/HTTPS, inline text, JSON, and archives
- 🔗 **Symlink Support**: Create symbolic links for files and directories (cross-platform)
- 📝 **Template Engines**: Nunjucks and Handlebars support with context variables
- ⚡ **Performance Optimized**: Direct copy when templating is disabled
- 📤 **Flexible Output**: File, stdout, or JSON output formats
- 🎯 **Protocol Syntax**: Use `file://`, `http://`, `https://`, `text://`, `json://`, `archive://` protocols
- 📁 **Nested Directories**: Preserves directory structure with deep nesting
- 🔄 **Multiple Sources**: Combine different providers in a single configuration
- 🎨 **Target Override**: Rename files during mapping
- 📦 **Archive Extraction**: Extract ZIP, TAR, TAR.GZ files with zero dependencies

## Installation

To install `@fnet/filemap`, use either npm or yarn:

```bash
npm install @fnet/filemap
```

or

```bash
yarn add @fnet/filemap
```

## Usage

The library exposes a single asynchronous function that takes a configuration object to process files from different sources. Here's a basic example of how to use it:

```javascript
import fileMap from '@fnet/filemap';

const config = {
  target: './output', // target directory where processed files will be stored
  sources: [
    {
      source: './local-dir',   // source directory
      target: 'local-output',  // created under ./output/local-output
      symlink: true,           // create a symlink instead of copying
    },
    {
      source: './logo.png',    // single file
      target: 'assets',        // creates ./output/assets/logo.png (target is treated as a folder)
    },
    {
      source: 'https://example.com/data.txt', // HTTP(S) source
      target: 'remote',                        // creates ./output/remote/data.txt
    },
  ],
  output: 'file',              // 'file' | 'stdout' | 'json'
  wdir: '/path/to/working/dir' // optional working directory for resolving plain file paths
};

await fileMap(config);
```

## Examples

### 1. Basic File Copying

Copy a single file or directory to the target location.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output',
  sources: [
    {
      source: './sample.txt',
      provider: 'file',
    },
  ],
});
```

### 2. Directory Copying

Copy entire directories with all contents.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './my-directory',
      provider: 'file',
    },
  ],
});
```

### 3. Symlink Creation

Create symbolic links instead of copying files (performance optimization).

```javascript
// File symlink
await fileMap({
  target: './output',
  sources: [
    {
      source: './sample.txt',
      provider: 'file',
      symlink: true,
    },
  ],
});

// Directory symlink
await fileMap({
  target: './output',
  sources: [
    {
      source: './my-directory',
      provider: 'file',
      symlink: true,
    },
  ],
});
```

### 4. Protocol Syntax

Use protocol-based syntax for cleaner configuration.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: 'file://./sample.txt',
    },
    {
      source: 'text://This is inline text content!',
    },
    {
      source: 'json://{"name": "filemap", "version": "1.0.0"}',
    },
  ],
});
```

### 5. Multiple Sources

Combine multiple sources in a single configuration.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './file1.txt',
      provider: 'file',
    },
    {
      source: './file2.txt',
      provider: 'file',
      target: 'renamed-file2.txt',
    },
    {
      source: './file3.txt',
      provider: 'file',
      target: 'subfolder/file3.txt',
    },
  ],
});
```

### 6. Target Name Override

Rename files during the mapping process.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './original-name.txt',
      provider: 'file',
      target: 'new-name.txt', // File will be renamed
    },
  ],
});
```

### 7. Nested Directories

Preserve deep directory structures.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './nested-dir', // Contains level1/level2/deep.txt
      provider: 'file',
    },
  ],
});
// Output: ./output/nested-dir/level1/level2/deep.txt
```

### 8. HTTP/HTTPS Provider

Fetch files from remote URLs.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: 'https://raw.githubusercontent.com/user/repo/main/readme.md',
      provider: 'https',
    },
  ],
});
```

### 9. Text Provider

Create files from inline text content.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: `
        This is a text provider test.
        It creates a file from inline text content.
      `,
      provider: 'text',
      target: 'generated.txt',
    },
  ],
});
```

### 10. JSON Provider

Create JSON files from inline JSON strings.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: '{"name": "filemap", "version": "1.0.0", "description": "File mapping tool"}',
      provider: 'json',
      target: 'config.json',
    },
  ],
});
```

### 11. Nunjucks Templates

Render files using Nunjucks template engine.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './template.njk', // Contains: Project: {{ name }}, Version: {{ version }}
      provider: 'file',
      context: {
        name: 'MyProject',
        version: '1.0.0',
      },
      engine: 'nunjucks',
      target: 'project-info.txt',
    },
  ],
});
```

### 12. Handlebars Templates

Render files using Handlebars template engine.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './template.hbr', // Contains: Project: {{name}}, Version: {{version}}
      provider: 'file',
      context: {
        name: 'MyProject',
        version: '2.0.0',
      },
      engine: 'handlebars',
      target: 'project-info.txt',
    },
  ],
});
```

### 13. Template Directory

Apply templates to all files in a directory.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './template-dir', // All .njk files will be rendered
      provider: 'file',
      context: {
        name: 'FilemapApp',
        version: '3.0.0',
        env: 'production',
        debug: false,
      },
      engine: 'nunjucks',
    },
  ],
});
```

### 14. Stdout Output

Print file contents to console instead of writing to disk.

```javascript
await fileMap({
  target: './output',
  output: 'stdout',
  sources: [
    {
      source: './sample.txt',
      provider: 'file',
    },
  ],
});
// Output:
// --- sample.txt ---
// [file contents]
```

### 15. JSON Output

Output file information as JSON.

```javascript
await fileMap({
  target: './output',
  output: 'json',
  sources: [
    {
      source: './sample.txt',
      provider: 'file',
    },
  ],
});
// Output:
// [
//   {
//     "file": "sample.txt",
//     "content": "[file contents]"
//   }
// ]
```

### 16. Mixed Providers

Combine different providers in a single configuration.

```javascript
await fileMap({
  target: './output',
  sources: [
    {
      source: './local-file.txt',
      provider: 'file',
      target: 'from-file.txt',
    },
    {
      source: 'https://example.com/remote.md',
      provider: 'https',
      target: 'remote-readme.md',
    },
    {
      source: `
        # Mixed Providers Test
        This file combines multiple providers.
      `,
      provider: 'text',
      target: 'readme.md',
    },
    {
      source: '{"test": "mixed", "providers": ["file", "http", "text", "json"]}',
      provider: 'json',
      target: 'manifest.json',
    },
  ],
});
```

### 17. Working Directory Support

Use the `wdir` option to specify a working directory for relative paths.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output',
  wdir: '.', // Working directory for resolving relative paths
  sources: [
    {
      source: '../tests/fixtures/sample.txt',
      provider: 'file',
    },
  ],
});
```

### 18. Archive Extraction

Extract ZIP, TAR, and TAR.GZ archives using native shell commands (zero dependencies).

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output',
  sources: [
    {
      source: './archive.zip',
      provider: 'archive',
    },
    {
      source: './data.tar.gz',
      provider: 'archive',
    },
    {
      source: 'archive://./files.tar', // Protocol syntax
    },
  ],
});
```

**Supported Formats:**
- ZIP files (`.zip`) - Uses `unzip` (macOS/Linux) or PowerShell `Expand-Archive` (Windows)
- TAR files (`.tar`) - Uses native `tar` command (all platforms)
- TAR.GZ files (`.tar.gz`, `.tgz`) - Uses native `tar -xzf` (all platforms)

**Features:**
- Zero npm dependencies - uses OS native tools
- Cross-platform support (Windows 10+, macOS, Linux)
- Preserves directory structure from archives
- Automatic cleanup of temporary extraction directories

## API Reference

### Main Function

```typescript
async function fileMap(config: Config): Promise<void>
```

### Configuration Object

```typescript
interface Config {
  target: string;           // Target directory path
  sources: Source[];        // Array of source configurations
  output?: 'file' | 'stdout' | 'json'; // Output format (default: 'file')
  provider?: object;        // Provider-specific configurations
  wdir?: string;           // Working directory for relative paths
}
```

### Source Configuration

```typescript
interface Source {
  source: string;          // Source path or content
  provider?: 'file' | 'http' | 'https' | 'text' | 'json'; // Provider type
  target?: string;         // Target filename or subdirectory
  symlink?: boolean;       // Create symlink instead of copying
  context?: object;        // Template context variables
  engine?: 'njk' | 'nunjucks' | 'hbr' | 'handlebars'; // Template engine
}
```

## Providers

### File Provider

Reads local files or directories.

**Features:**
- Single file copying
- Directory copying (recursive)
- Symlink creation (file and directory)
- Nested directory support
- Performance optimized (direct copy when no templating)

**Protocol:** `file://`

### HTTP/HTTPS Provider

Fetches content from remote URLs.

**Features:**
- HTTP and HTTPS support
- Custom headers support
- Automatic filename extraction from URL

**Protocol:** `http://` or `https://`

### Text Provider

Creates files from inline text content.

**Features:**
- Inline text content
- Template support
- Custom filename

**Protocol:** `text://`

### JSON Provider

Creates JSON files from inline JSON strings.

**Features:**
- Automatic JSON parsing and formatting
- Pretty-print with 2-space indentation
- Custom filename

**Protocol:** `json://`

### Archive Provider

Extracts archive files using native shell commands (zero npm dependencies).

**Features:**
- ZIP extraction (`.zip`)
- TAR extraction (`.tar`)
- TAR.GZ extraction (`.tar.gz`, `.tgz`)
- Cross-platform support (Windows 10+, macOS, Linux)
- Preserves directory structure
- Automatic cleanup of temporary files
- Zero dependencies - uses OS native tools

**Protocol:** `archive://`

**Supported Platforms:**
- **macOS/Linux**: Uses `unzip` and `tar` commands
- **Windows**: Uses PowerShell `Expand-Archive` and `tar` (Windows 10+)

## Template Engines

### Nunjucks

**Engine names:** `njk`, `nunjucks`

**Example:**
```javascript
{
  source: './template.njk',
  context: { name: 'World' },
  engine: 'nunjucks'
}
```

**Template syntax:**
```
Hello {{ name }}!
```

### Handlebars

**Engine names:** `hbr`, `handlebars`

**Example:**
```javascript
{
  source: './template.hbr',
  context: { name: 'World' },
  engine: 'handlebars'
}
```

**Template syntax:**
```
Hello {{name}}!
```

## Output Formats

### File Output (default)

Writes files to the target directory.

```javascript
{
  output: 'file' // or omit (default)
}
```

### Stdout Output

Prints file contents to console.

```javascript
{
  output: 'stdout'
}
```

**Output format:**
```
--- filename.txt ---
[file contents]
```

### JSON Output

Outputs file information as JSON array.

```javascript
{
  output: 'json'
}
```

**Output format:**
```json
[
  {
    "file": "filename.txt",
    "content": "[file contents]"
  }
]
```

## Test Coverage

Filemap has comprehensive test coverage with **23 automated tests** covering all features:

### File Provider Tests (8)
- ✅ Basic file copying
- ✅ Directory copying
- ✅ File symlink creation
- ✅ Protocol syntax (`file://`)
- ✅ Multiple sources
- ✅ Target name override
- ✅ Directory symlink creation
- ✅ Nested directories (3 levels deep)

### HTTP Provider Tests (1)
- ✅ HTTPS fetch from remote URL

### Text Provider Tests (2)
- ✅ Inline text content
- ✅ Protocol syntax (`text://`)

### JSON Provider Tests (2)
- ✅ Inline JSON content
- ✅ Protocol syntax (`json://`)

### Archive Provider Tests (3)
- ✅ ZIP extraction
- ✅ TAR.GZ extraction
- ✅ Protocol syntax (`archive://`)

### Template Engine Tests (3)
- ✅ Nunjucks single file
- ✅ Handlebars single file
- ✅ Nunjucks entire directory

### Output Format Tests (2)
- ✅ Stdout output
- ✅ JSON output

### Advanced Feature Tests (2)
- ✅ Working directory support
- ✅ Mixed providers in single config

**Total: 23/23 tests passing (100% success rate)**

## Performance Optimizations

1. **Direct Copy**: When templating is disabled, files are copied directly without reading content into memory
2. **Symlinks**: Use symlinks instead of copying for large directories
3. **Lazy Loading**: Template engines are loaded only when needed
4. **Efficient Directory Traversal**: Optimized recursive directory handling

## Cross-Platform Support

- ✅ **Windows**: Junction symlinks for directories, file symlinks for files
- ✅ **macOS**: Native symlink support
- ✅ **Linux**: Native symlink support

## Best Practices

1. **Use symlinks for large directories** to save disk space and improve performance
2. **Disable templating when not needed** to benefit from direct copy optimization
3. **Use protocol syntax** for cleaner, more readable configurations
4. **Organize sources by provider type** for better maintainability
5. **Use working directory** to simplify relative path management

## Troubleshooting

### Symlink Permission Issues on Windows

On Windows, creating symlinks may require administrator privileges. Run your terminal as administrator or enable Developer Mode in Windows Settings.

### Template Not Rendering

Make sure you specify both `context` and `engine` properties:

```javascript
{
  source: './template.njk',
  context: { name: 'value' }, // Required
  engine: 'nunjucks'          // Required
}
```

### File Not Found

Check that:
1. The source path is correct
2. The `wdir` is set properly if using relative paths
3. The file exists at the specified location

## Acknowledgement

This library leverages external libraries such as `nunjucks` and `handlebars` for template processing. Special thanks to all contributors who made this project possible.
