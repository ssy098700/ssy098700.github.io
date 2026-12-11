// 업무일지 빌드: src/app.jsx + src/styles.css → index.html (브라우저에서 바로 실행, Babel 불필요)
import {transformSync} from 'esbuild'
import {readFileSync,writeFileSync} from 'fs'
const jsx=readFileSync('src/app.jsx','utf8'), css=readFileSync('src/styles.css','utf8')
const js=transformSync(jsx,{loader:'jsx',jsx:'transform',jsxFactory:'React.createElement',jsxFragment:'React.Fragment',target:'es2019'}).code
const html=`<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>D2C 업무일지</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>📓</text></svg>">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600;700&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@2.44.0/tabler-icons.min.css">
<script src="https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/marked@12.0.2/marked.min.js"></script>
<style>
${css}</style>
</head>
<body>
<div id="root"></div>
<!-- 이 아래 코드는 src/app.jsx에서 자동으로 만들어집니다. 수정은 src/app.jsx에서 하고 node build.mjs 실행 -->
<script>
${js}</script>
</body>
</html>
`
writeFileSync('index.html',html); console.log('index.html',html.length,'bytes')
