import {readFileSync,writeFileSync} from 'node:fs'
const read=file=>readFileSync('dist/'+file,'utf8')
const html=read('index.html')
 .replace(/<link[^>]*href="\/([^"]+\.css)"[^>]*>/,(_,path)=>'<style>'+read(path)+'</style>')
 .replace(/<script[^>]*src="\/([^"]+\.js)"[^>]*><\/script>/,(_,path)=>'<script type="module">'+read(path).replaceAll('</script','<\\/script')+'</script>')
writeFileSync('Carvebound.html',html)
