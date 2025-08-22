# @fnet/filemap

@fnet/filemap helps you map and process files from various sources into a target directory. It streamlines fetching, organizing, and optionally transforming content from local paths and remote sources.

## How It Works

Provide a list of sources and a target. The tool gathers content from each source, optionally renders it via a template engine when context is provided, and outputs either to files, to the console, or as JSON.

## Key Features

- Multiple sources: local files, HTTP/HTTPS, Git, AWS S3, Google Cloud Storage, text/JSON
- Template rendering: Nunjucks and Handlebars
- Symlink support with cross‑platform behavior
- Flexible outputs: directory, stdout, or JSON
- Performance‑optimized when templating is off

## Conclusion

@fnet/filemap simplifies managing files from diverse sources so you can focus on your workflow. Whether you’re working with simple text or cloud-stored assets, it makes mapping and processing straightforward.
