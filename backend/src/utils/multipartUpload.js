const path = require('path');

const MAX_HEADER_OVERHEAD = 16 * 1024;

function extractBoundary(contentType) {
    if (!contentType || !contentType.toLowerCase().includes('multipart/form-data')) {
        return null;
    }
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
    return match ? (match[1] || match[2]) : null;
}

function readRequestBuffer(req, limitBytes) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let total = 0;

        req.on('data', (chunk) => {
            total += chunk.length;
            if (total > limitBytes) {
                const err = new Error('Uploaded file exceeds the maximum allowed size');
                err.status = 413;
                req.destroy();
                reject(err);
                return;
            }
            chunks.push(chunk);
        });

        req.on('end', () => resolve(Buffer.concat(chunks)));
        req.on('error', reject);
    });
}

/**
 * Parse a single uploaded file from a multipart/form-data request.
 */
async function parseSingleFileUpload(req, options = {}) {
    const {
        fieldName = 'resume',
        maxBytes = 5 * 1024 * 1024,
        allowedExtensions = ['.pdf', '.doc', '.docx']
    } = options;

    const boundary = extractBoundary(req.headers['content-type']);
    if (!boundary) {
        const err = new Error('Request must use multipart/form-data');
        err.status = 400;
        throw err;
    }

    const rawBody = await readRequestBuffer(req, maxBytes + MAX_HEADER_OVERHEAD);
    const delimiter = Buffer.from(`--${boundary}`);
    const headerSeparator = Buffer.from('\r\n\r\n');

    let pos = rawBody.indexOf(delimiter);
    while (pos !== -1) {
        const nextPos = rawBody.indexOf(delimiter, pos + delimiter.length);
        if (nextPos === -1) break;

        let part = rawBody.subarray(pos + delimiter.length, nextPos);
        if (part.subarray(0, 2).equals(Buffer.from('\r\n'))) {
            part = part.subarray(2);
        }
        if (part.subarray(part.length - 2).equals(Buffer.from('\r\n'))) {
            part = part.subarray(0, part.length - 2);
        }

        const headerEnd = part.indexOf(headerSeparator);
        if (headerEnd !== -1) {
            const headerText = part.subarray(0, headerEnd).toString('utf8');
            const nameMatch = headerText.match(/name="([^"]+)"/i);
            const filenameMatch = headerText.match(/filename="([^"]*)"/i);

            if (nameMatch && nameMatch[1] === fieldName && filenameMatch && filenameMatch[1]) {
                const originalName = path.basename(filenameMatch[1]);
                const ext = path.extname(originalName).toLowerCase();

                if (!allowedExtensions.includes(ext)) {
                    const err = new Error(`Unsupported file type. Allowed: ${allowedExtensions.join(', ')}`);
                    err.status = 400;
                    throw err;
                }

                const fileBuffer = part.subarray(headerEnd + headerSeparator.length);
                if (fileBuffer.length === 0) {
                    const err = new Error('Uploaded file is empty');
                    err.status = 400;
                    throw err;
                }
                if (fileBuffer.length > maxBytes) {
                    const err = new Error('Uploaded file exceeds the maximum allowed size');
                    err.status = 413;
                    throw err;
                }

                return { originalName, ext, buffer: fileBuffer };
            }
        }

        pos = nextPos;
    }

    const err = new Error(`No file found in "${fieldName}" field`);
    err.status = 400;
    throw err;
}

module.exports = { parseSingleFileUpload };
