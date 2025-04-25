# @fnet/filemap Developer Guide

## Overview
`@fnet/filemap` is a library designed to simplify the process of mapping and managing files from various sources into a specified target directory. It supports multiple file providers including local files, HTTP sources, AWS S3, Google Cloud Storage, and simple text or JSON. It also supports rendering content using template engines like Nunjucks and Handlebars. Developers can use this library to automate the integration and transformation of data from different sources into their applications.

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
      source: './local-dir',   // source directory or file
      target: 'local-output',  // target subdirectory within the target directory
      symlink: true,           // if true, create a symlink instead of copying
    },
    {
      source: 'http://example.com/data.txt', // HTTP source
      context: { name: 'World' },            // template context for rendering
      engine: 'handlebars',                  // template engine to use
    },
  ],
  output: 'file',              // output mode: 'file', 'stdout', or 'json'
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

### Fetch and Render HTTP Content
Fetch content from an HTTP source and render it with a template engine.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './output-http',
  sources: [
    {
      source: 'http://example.com/template',
      context: { name: 'Developer' },
      engine: 'nunjucks',
      target: 'rendered-template.html',
    },
  ],
});
```

### AWS S3 File Mapping
Fetch a file from AWS S3 and store it in a local directory.

```javascript
import fileMap from '@fnet/filemap';

await fileMap({
  target: './s3-output',
  sources: [
    {
      source: 'my-bucket/path/to/file.txt',
      provider: { region: 'us-east-1', accessKeyId: 'your-access-key-id', secretAccessKey: 'your-secret-access-key' },
    },
  ],
});
```

## Acknowledgement
This library leverages several external libraries such as `@aws-sdk/client-s3` for AWS S3 operations, `@google-cloud/storage` for Google Cloud Storage, `nunjucks`, and `handlebars` for template processing to enhance its functionality. Special thanks to contributors who made these integrations possible.