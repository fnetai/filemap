# @fnet/filemap Developer Guide

## Overview

`@fnet/filemap` maps and manages files from various sources into a target directory. It supports multiple providers: local files, HTTP/HTTPS, AWS S3, Google Cloud Storage, Git repositories, and direct text/JSON content. It supports templating with Nunjucks or Handlebars and is optimized to avoid unnecessary file reads (direct copy when templating is off). It also handles cross-platform symlinks and safe transitions between symlinks and regular files/directories.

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

### Local File Mapping

Map a local directory to a target directory, creating symlinks instead of copying.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output-dir',
  sources: [
    {
      source: './some-local-dir',
      symlink: true, // Creates a symlink instead of copying files
    },
  ],
});
```

### Fetch HTTP/HTTPS and render (optional)

Fetch content from an HTTP or HTTPS source and optionally render it with a template engine.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output-http',
  sources: [
    {
      source: 'https://example.com/page.html', // https also supported
      target: 'pages',                         // creates ./output-http/pages/page.html
    },
    {
      source: 'https://example.com/template',
      context: { name: 'Developer' },
      engine: 'nunjucks',
      target: 'rendered.html',
    },
  ],
});
```

### AWS S3 and Google Cloud Storage

Fetch files from AWS S3 or Google Cloud Storage and store locally.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './cloud-output',
  sources: [
    {
      // AWS S3
      source: 'my-bucket/path/to/file.txt',
      provider: { name: 'aws', region: 'us-east-1', accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY },
    },
    {
      // Google Cloud Storage
      source: 'my-gcs-bucket/path/to/file.txt',
      provider: { name: 'gcloud', projectId: process.env.GOOGLE_CLOUD_PROJECT, keyFilename: '/path/to/key.json' },
    },
  ],
});
```

### Text and JSON Providers

Use the text or json provider to directly include content.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './inline-output',
  sources: [
    {
      // Text via protocol syntax
      source: 'text://Hello, this is direct text content!',
      target: 'hello.txt',
    },
    {
      // Text via explicit provider
      source: 'This is also direct text content with {{ variable }}!',
      provider: 'text',
      target: 'template.txt',
      context: { variable: 'template support' },
    },
    {
      // JSON via explicit provider (pretty-prints)
      source: '{"a":1,"b":2}',
      provider: 'json',
      target: 'data.json',
    },
  ],
});
```

### Git Provider

Clone a Git repository and use its files. You can specify branch, depth (shallow clone), submodules, and an optional path within the repo.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './git-output',
  sources: [
    {
      // Using protocol syntax
      source: 'git://https://github.com/username/repo.git',
      target: 'repo-files',
    },
    {
      // Using explicit provider syntax with options
      source: 'https://github.com/username/repo.git',
      provider: { name: 'git', branch: 'main', depth: 1, submodules: true, path: 'src/components' },
      target: 'repo-files-explicit',
    },
  ],
});
```

### Working Directory Support

Use the `wdir` option to specify a working directory for relative paths. You can set it at the root level or at the source level.

#### Root Level Working Directory

```javascript
import fileMap from '@fnet/filemap';
import path from 'path';

// Get the project root directory
const projectRoot = path.resolve(__dirname, '..');

await fileMap({
  target: './output',
  // All relative paths will be resolved relative to projectRoot
  wdir: projectRoot,
  sources: [
    {
      source: './relative/path/to/file.txt', // This path is relative to root wdir
      target: 'file.txt',
    },
    {
      source: './templates', // This path is relative to root wdir
      target: 'templates',
    },
  ],
});
```

#### Source Level Working Directory

```javascript
import fileMap from '@fnet/filemap';
import path from 'path';

await fileMap({
  target: './output',
  sources: [
    {
      source: './file.txt', // This path is relative to source wdir
      target: 'file.txt',
      // This wdir only applies to this source
      wdir: path.resolve(__dirname, '../templates'),
    },
    {
      source: './config.json', // This path is relative to source wdir
      target: 'config.json',
      // Each source can have its own wdir
      wdir: path.resolve(__dirname, '../config'),
    },
  ],
});
```

## Acknowledgement

This library leverages several external libraries such as `@aws-sdk/client-s3` for AWS S3 operations, `@google-cloud/storage` for Google Cloud Storage, `nunjucks`, and `handlebars` for template processing to enhance its functionality. Special thanks to contributors who made these integrations possible.
