const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const url = require('url');

const PORT = 3000;
const WORKSPACE = path.join(__dirname, 'workspace');

// Ensure workspace folder exists
if (!fs.existsSync(WORKSPACE)) {
    fs.mkdirSync(WORKSPACE, { recursive: true });
}

// HTTP server for static files and API
const server = http.createServer((req, res) => {
    const parsedUrl = url.parse(req.url, true);

    // File management API
    if (parsedUrl.pathname.startsWith('/api')) {
        res.setHeader('Content-Type', 'application/json');

        // List files
        if (parsedUrl.pathname === '/api/files') {
            try {
                const files = fs.readdirSync(WORKSPACE);
                res.end(JSON.stringify(files));
            } catch (err) {
                res.end(JSON.stringify([]));
            }
            return;
        }

        // Read a file
        if (parsedUrl.pathname === '/api/read' && parsedUrl.query.name) {
            const filePath = path.join(WORKSPACE, path.basename(parsedUrl.query.name));
            if (fs.existsSync(filePath)) {
                const content = fs.readFileSync(filePath, 'utf-8');
                res.end(JSON.stringify({ content }));
            } else {
                res.end(JSON.stringify({ content: '' }));
            }
            return;
        }

        // Save a file
        if (parsedUrl.pathname === '/api/save' && parsedUrl.query.name) {
            let body = '';
            req.on('data', chunk => body += chunk);
            req.on('end', () => {
                try {
                    fs.writeFileSync(path.join(WORKSPACE, path.basename(parsedUrl.query.name)), body);
                    res.end(JSON.stringify({ status: 'ok' }));
                } catch (err) {
                    res.end(JSON.stringify({ status: 'error' }));
                }
            });
            return;
        }

        // Delete a file
        if (parsedUrl.pathname === '/api/delete' && parsedUrl.query.name) {
            const filePath = path.join(WORKSPACE, path.basename(parsedUrl.query.name));
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            res.end(JSON.stringify({ status: 'ok' }));
            return;
        }

        res.end(JSON.stringify({ status: 'unknown endpoint' }));
        return;
    }

    // Serve static files
    let filePath = path.join(__dirname, 'public', req.url === '/' ? 'index.html' : req.url);
    const ext = path.extname(filePath);
    let contentType = 'text/html';
    if (ext === '.js') contentType = 'text/javascript';
    if (ext === '.css') contentType = 'text/css';

    fs.readFile(filePath, (err, content) => {
        if (err) {
            res.writeHead(404);
            res.end('Not found');
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content);
        }
    });
});

// WebSocket server for real-time code
const wss = new WebSocket.Server({ server });
let codeContent = '';

wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'init', code: codeContent }));

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            if (data.type === 'codeUpdate') {
                codeContent = data.code;

                wss.clients.forEach(client => {
                    if (client.readyState === WebSocket.OPEN && client !== ws) {
                        client.send(JSON.stringify({ type: 'codeUpdate', code: codeContent }));
                    }
                });
            }
        } catch (err) {
            console.error('Invalid WebSocket message', err);
        }
    });
});

server.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});
