# @fnet/filemap

@fnet/filemap is a utility that helps you efficiently map and process files from various sources to a target directory. It supports reading, transforming, and organizing files sourced from local file systems, URLs, and cloud storage, streamlining the management of file-based workflows.

## How It Works

This project operates by taking a list of file sources, fetching the required content, and optionally transforming it using templates. The processed files can either be outputted to a specified directory, console, or in JSON format. It supports creating symlinks for files, parsing JSON, and rendering templates using Nunjucks or Handlebars.

## Key Features

- **Versatile Source Support**: Handles files from the local file system, HTTP URLs, AWS S3, and Google Cloud Storage.
- **Symlink Creation**: Optionally creates symbolic links instead of copying content.
- **Template Rendering**: Processes file content with dynamic context using Nunjucks or Handlebars template engines.
- **Multiple Output Options**: Output processed files to a directory, standard output, or as JSON.
- **Error Handling**: Provides console feedback for operations, ensuring transparency and error notification.

## Conclusion

@fnet/filemap simplifies the process of managing files from multiple sources, offering a reliable way to fetch, process, and store them according to your workflow needs. Whether you are dealing with simple text files or more complex cloud storage structures, this utility makes file mapping and processing straightforward and efficient.