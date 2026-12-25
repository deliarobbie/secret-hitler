import { readFile, writeFile, mkdir, cp } from 'node:fs/promises'
import { build } from 'esbuild'

await mkdir('dist',{recursive:true})
for(const file of ['app.js','style.css','images','privacy.html','tos.html','legal.css']){
  await cp('public/'+file,'dist/'+file,{recursive:true})
}
const html=await readFile('public/index.html','utf8')
await writeFile('dist/index.html',html.replace('<script defer src="app.js"></script>','<script type="module" src="/discord.js"></script>'))
await build({entryPoints:['discord.js'],outfile:'dist/discord.js',bundle:true,format:'esm',minify:true,target:'es2022'})
