# Hostinger: runtime Node para agentes
O projeto continua entregando HTML e assets estáticos em dist, mas agora usa server.mjs para negociação Markdown, Link headers e o MCP de leitura.
## Configuração
- Repositório: rangelac/AgenciaZeroUmdigital, branch main.
- Node.js: 24.x.
- Instalação: npm install (não há dependências externas).
- Build: npm run build.
- Modo: aplicação Node.js com servidor, e não somente hospedagem estática Vite.
- Arquivo de entrada: server.mjs na raiz.
- Start: npm start.
- PORT: usar a porta fornecida pela hospedagem. O servidor lê process.env.PORT.
- NODE_ENV=production; HOST=0.0.0.0 se a hospedagem exigir bind externo.
- Preservar o checkout, server.mjs e dist. Servir só dist em um CDN não executa o backend.
## Verificar após implantação
GET / e HEAD /: 200, HTML e Link para /llms.txt e /index.md.
GET / com Accept: text/markdown: 200, Content-Type text/markdown e Vary: Accept.
GET /robots.txt, /sitemap.xml, /llms.txt e /index.md: 200.
GET /sobre/, /contato/, /termos/ e /privacidade/: 200.
GET /.well-known/mcp/server-card.json e /mcp/server-card: 200.
POST /mcp initialize e tools/list: respostas JSON-RPC válidas.
GET /mcp retorna 405 por não oferecer SSE contínuo, conforme o transporte da revisão suportada.
O endpoint suporta MCP 2025-06-18, sem sessões, somente leitura. Não recebe mensagens ou pagamentos.
## Caso permaneça no modo estático
As páginas, robots, sitemap, llms.txt, arquivos .md e WebMCP podem ser publicados como arquivos. A negociação por Accept, os cabeçalhos de resposta e o endpoint MCP precisam do processo Node. Os cartões MCP só são servidos pelo processo Node, para não anunciar um endpoint que o modo estático não implementa.
## Estado de publicação desta alteração
O conector Hostinger não estava exposto entre as ferramentas da sessão. A configuração local consultada aponta para um servidor stdio antigo; não foi alterada. A rede local não resolve o domínio e a consulta externa também não abriu o site.
A implantação e a mudança de modo da hospedagem não foram executadas nem confirmadas.
