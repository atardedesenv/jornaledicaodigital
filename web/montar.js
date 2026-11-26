// Gera dist/index.html: um unico arquivo com React, Tailwind e os icones embutidos.
// Uso: npm run build
const { execSync } = require('child_process');
const fs = require('fs');

fs.mkdirSync('dist', { recursive: true });
execSync('npx esbuild src/app.jsx --bundle --minify --format=iife --jsx=automatic --define:process.env.NODE_ENV=\\"production\\" --target=es2020 --outfile=dist/app.js --log-level=warning', { stdio: 'inherit' });
execSync('npx tailwindcss -i src/entrada.css -o dist/app.css --minify', { stdio: 'inherit' });

const js = fs.readFileSync('dist/app.js', 'utf8').replace(/<\/script/g, '<\\/script');
const css = fs.readFileSync('dist/app.css', 'utf8');
const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#1f6dc4">
<meta name="description" content="Edição Digital do jornal A TARDE: leia a edição do dia, página por página.">
<title>Edição Digital | A TARDE</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700;8..60,800&display=swap" rel="stylesheet">
<style>
${css}
</style>
</head>
<body>
<div id="root"></div>
<noscript>Ative o JavaScript para acessar a Edição Digital.</noscript>
<script>${js}</script>
</body>
</html>`;
fs.writeFileSync('dist/index.html', html);
fs.unlinkSync('dist/app.js');
fs.unlinkSync('dist/app.css');
console.log(`dist/index.html gerado (${Math.round(html.length / 1024)} KB)`);
