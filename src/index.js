import { promises as fs } from 'node:fs';
import path from 'node:path';

/**
 * Ensures the directory for a given file path exists.
 */
const ensureDir = async (filePath) => {
    const dir = path.dirname(filePath);
    await fs.mkdir(dir, { recursive: true });
};

/**
 * Creates a symbolic link if it doesn't already exist.
 */
const createSymlink = async (targetPath, sourcePath, type) => {
    try {
        const existingLink = await fs.lstat(targetPath).catch(() => null);
        
        if (existingLink) {
            const existingTarget = await fs.readlink(targetPath).catch(() => null);
            if (existingTarget === sourcePath) {
                console.log(`Symlink already exists: ${targetPath} → ${sourcePath}`);
                return;
            }
            console.warn(`Symlink mismatch, removing: ${targetPath}`);
            await fs.unlink(targetPath);
        }

        await fs.symlink(sourcePath, targetPath, type);
        console.log(`Symlink (${type}) created: ${targetPath} → ${sourcePath}`);
    } catch (error) {
        console.error(`Error creating symlink: ${error.message}`);
    }
};

/**
 * Reads local files or directories. Supports symlink creation.
 */
const fileProvider = async (source, options) => {
    const absolutePath = path.resolve(source);
    const stat = await fs.stat(absolutePath);

    if (options?.symlink) {
        return [{ 
            name: path.basename(absolutePath), 
            path: absolutePath, 
            isSymlink: true, 
            isDir: stat.isDirectory() 
        }];
    }

    if (stat.isDirectory()) {
        const files = await fs.readdir(absolutePath);
        return Promise.all(
            files.map(async (file) => ({
                name: file,
                content: await fs.readFile(path.join(absolutePath, file), 'utf8'),
            }))
        );
    }

    return [{ name: path.basename(absolutePath), content: await fs.readFile(absolutePath, 'utf8') }];
};

/**
 * Fetches content from an HTTP URL using built-in fetch.
 */
const httpProvider = async (source, options) => {
    const headers = options?.headers || {};
    const response = await fetch(`http://${source}`, { headers });
    if (!response.ok) throw new Error(`Failed to fetch http://${source}`);
    return [{ name: path.basename(source), content: await response.text() }];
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
 */
const textProvider = async (source, options) => [{ name: 'text.txt', content: source }];

/**
 * Parses JSON content.
 */
const jsonProvider = async (source, options) => [{ name: 'data.json', content: JSON.stringify(JSON.parse(source), null, 2) }];

/**
 * Dynamically loads the requested template engine and processes content.
 */
const renderTemplate = async (engine, content, context) => {
    if (!context) return content;

    if (engine === 'nunjucks') {
        const nunjucks = await import('nunjucks');
        return nunjucks.renderString(content, context);
    }
    if (engine === 'handlebars') {
        const Handlebars = (await import('handlebars')).default;
        return Handlebars.compile(content)(context);
    }
    
    throw new Error(`Unsupported template engine: ${engine}`);
};

/**
 * Maps and processes files from various sources into the target directory.
 */
export default async ({ target, sources, output = 'file', provider = {} }) => {
    try {
        await fs.mkdir(target, { recursive: true });

        const providers = {
            file: fileProvider,
            http: httpProvider,
            aws: awsProvider,
            gcloud: gcloudProvider,
            text: textProvider,
            json: jsonProvider,
        };

        let results = [];

        for (const { source, target: targetName, context, engine = 'nunjucks', symlink = false, provider: customProvider } of sources) {
            let providerName = 'file', remainingPart = source;
            if (source.includes('://')) [providerName, remainingPart] = source.split('://');
            else remainingPart = path.resolve(remainingPart);

            if (!providers[providerName]) throw new Error(`Unsupported provider: ${providerName}`);

            let options = { ...provider[providerName], ...customProvider, symlink };
            let fileDataList = await providers[providerName](remainingPart, options);

            for (const fileData of fileDataList) {
                let finalName = targetName ? path.join(targetName, fileData.name) : fileData.name;
                let targetPath = path.join(target, finalName);

                if (symlink && fileData.isSymlink) {
                    await ensureDir(targetPath);
                    const symlinkType = fileData.isDir ? 'dir' : 'file';
                    await createSymlink(targetPath, fileData.path, symlinkType);
                } else {
                    let fileContent = await renderTemplate(engine, fileData.content, context);
                    if (output === 'file') {
                        await ensureDir(targetPath);
                        await fs.writeFile(targetPath, fileContent, 'utf8');
                    } else if (output === 'stdout') {
                        console.log(`\n--- ${finalName} ---\n${fileContent}\n`);
                    } else if (output === 'json') {
                        results.push({ file: finalName, content: fileContent });
                    }
                }
            }
        }

        if (output === 'json') {
            console.log(JSON.stringify(results, null, 2));
        }

        console.log(`Mapping completed successfully!`);
    } catch (error) {
        console.error(`Error: ${error.message}`);
    }
};