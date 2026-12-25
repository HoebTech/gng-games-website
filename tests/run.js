// Serves the site locally and runs every part in parallel: node run.js [file:part ...]
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png' };
const all = [
    ...['layoutA', 'layoutB', 'links', 'tournaments', 'menu', 'keys', 'motion', 'axe'].map(p => 'site:' + p),
    ...['linked', 'top', 'survey', 'trivia', 'dialog', 'layout', 'axe', 'privacy'].map(p => 'demos:' + p),
];
// These run after the parts above: all at once is enough load to time out page loads
const fold = ['hero', 'book', 'tabletop', 'sweep', 'rotate'].map(p => 'fold:' + p);
const parts = process.argv.length > 2 ? process.argv.slice(2) : all;

const server = http.createServer((req, res) => {
    const name = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(root, name === '/' ? 'index.html' : name);
    fs.readFile(file, (err, data) => {
        if (err || !file.startsWith(root)) { res.writeHead(name === '/favicon.ico' ? 204 : 404); return res.end(); }
        res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
    });
});
const run = (cmd, args, env) => new Promise(done => {
    const child = spawn(cmd, args, { cwd: __dirname, env: { ...process.env, ...env } });
    let out = '';
    child.stdout.on('data', d => out += d);
    child.stderr.on('data', d => out += d);
    child.on('close', code => { process.stdout.write(out); done({ code, out }); });
});
server.listen(0, async () => {
    const U = `http://localhost:${server.address().port}/`;
    const start = p => { const [file, part] = p.split(':'); return run('node', [file + '.js'], { U, PART: part }); };
    const jobs = parts.map(start);
    if (parts === all) jobs.push(run('npx', ['html-validate', '--config', 'htmlvalidate.json', '../index.html']).then(r => { console.log('html-validate:', r.code ? 'FAILED' : 'valid'); return r; }));
    const results = await Promise.all(jobs);
    if (parts === all) results.push(...await Promise.all(fold.map(start)));
    const sum = i => results.reduce((n, r) => n + Number((r.out.match(/\] (\d+) passed, (\d+) failed/) || [])[i] || 0), 0);
    const crashed = results.filter(r => r.code && !/\d+ failed/.test(r.out)).length;
    console.log(`TOTAL: ${sum(1)} passed, ${sum(2)} failed${crashed ? `, ${crashed} parts did not finish` : ''}`);
    server.close();
    process.exit(results.some(r => r.code) ? 1 : 0);
});
