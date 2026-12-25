import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {createRoom} from './room.mjs'

const port=Number(process.env.PORT || 4173)
const address='127.0.0.1'
const files={'/':'index.html','/app.js':'app.js','/style.css':'style.css'}
for(const name of ['privacy','tos']){
  for(const suffix of ['','/','.html'])files['/'+name+suffix]=name+'.html'
}
files['/legal.css']='legal.css'
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png'}
// Resolve image files at request time so new artwork needs no server restart.
const imagePath=/^\/images\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:png|svg)$/i
const {update}=createRoom()
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  if(![address+':'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403).end();return}
  const path=req.url.split('?')[0]
  if(['GET','HEAD'].includes(req.method) && (Object.hasOwn(files,path)||imagePath.test(path))){
    const file=files[path]??path.slice(1)
    const ext=file.split('.').at(-1).toLowerCase()
    res.setHeader('Content-Type',types[ext]+(ext==='png'?'':'; charset=utf-8'))
    try{
      res.end(await readFile(new URL('./public/'+file,import.meta.url)))
    }catch(error){
      res.writeHead(error.code==='ENOENT'?404:500).end()
    }
  }else if(req.method==='POST'&&req.url==='/room'&&req.headers['content-type']==='application/json'&&req.headers.origin==='http://'+req.headers.host){
    res.setHeader('Content-Type','application/json')
    try{
      let body=''
      req.setEncoding('utf8')
      for await(const data of req){body+=data;if(body.length>2048) throw Error('Too long.')}
      res.end(JSON.stringify(update(JSON.parse(body))))
    }catch(e){res.writeHead(400).end(JSON.stringify({error:e.message}))}
  }else res.writeHead(404).end()
}).listen(port,address,()=>console.log('Local lobby at http://'+address+':'+port))

