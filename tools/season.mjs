// Сезонные фото. Робот запускает этот файл перед каждой публикацией и раз в сутки.
// Правило: весна с 20 марта, лето с 20 июня, осень с 20 сентября, зима с 20 декабря (время Алматы).
// Для каждого места на сайте (seasons/slots.json): если есть seasons/<сезон>/<id>.jpg,
// из него делаются файлы точно тех же размеров, что и обычные. Нет фото или ошибка: остаётся обычное фото.
// Этот файл никогда не останавливает публикацию.
import fs from "node:fs";
import path from "node:path";

export function seasonOf(date){
  const k=(date.getUTCMonth()+1)*100+date.getUTCDate();
  return k>=320&&k<620?"spring":k>=620&&k<920?"summer":k>=920&&k<1220?"autumn":"winter";
}
const root=process.cwd();
const now=process.env.SEASON_DATE?new Date(process.env.SEASON_DATE+"T12:00:00Z"):new Date(Date.now()+5*3600e3);
const season=seasonOf(now);
const report={season,date:now.toISOString().slice(0,10),checked:new Date().toISOString(),applied:[],usual:[],failed:[]};
const PAGES=["index.html","private.html","shared.html"];

try{
  const {slots}=JSON.parse(fs.readFileSync(path.join(root,"seasons/slots.json"),"utf8"));
  let sharp=null, own={};
  // Свои описания фото для сезона (необязательно): seasons/<сезон>/alts.json = {"<id>":{"en":"…","ms":"…"}}
  try{own=JSON.parse(fs.readFileSync(path.join(root,"seasons",season,"alts.json"),"utf8"))}catch(e){}
  for(const s of slots){
    const src=path.join(root,"seasons",season,s.id+".jpg");
    if(!fs.existsSync(src)){report.usual.push(s.id); continue}
    try{
      if(!sharp) sharp=(await import("sharp")).default;
      const made=[];
      for(const [file,w,h] of s.out){
        const dst=path.join(root,file), limit=Math.max(fs.existsSync(dst)?fs.statSync(dst).size*1.1:0,w*h*0.11);
        let buf=null;
        // для отдельного размера можно дать свой кадр: seasons/<сезон>/<имя файла без расширения>.jpg (например h-family-m.jpg)
        const special=path.join(root,"seasons",season,path.basename(file).replace(/\.\w+$/,"")+".jpg"), from=special!==src&&fs.existsSync(special)?special:src;
        for(const q of [72,64,56,48,40,32]){
          const img=sharp(from).rotate().resize(w,h,{fit:"cover",position:sharp.strategy.attention});
          buf=await (file.endsWith(".jpg")?img.jpeg({quality:q+8,mozjpeg:true,progressive:true}):img.webp({quality:q,effort:6})).toBuffer();
          if(buf.length<=limit) break;
        }
        const meta=await sharp(buf).metadata();
        if(meta.width!==w||meta.height!==h) throw new Error("size "+meta.width+"x"+meta.height+" instead of "+w+"x"+h);
        made.push([dst,buf]);
      }
      for(const [dst,buf] of made) fs.writeFileSync(dst,buf);     // пишем только когда все размеры готовы
      for(const p of PAGES){
        const f=path.join(root,p); let t=fs.readFileSync(f,"utf8"), t0=t;
        (s.alt||[]).forEach(([from,to],i)=>{const o=own[s.id]&&own[s.id][i?"ms":"en"]; t=t.split(from).join(String(o||to).replace(/["<>]/g,""))});
        if(t!==t0) fs.writeFileSync(f,t);
      }
      report.applied.push(s.id);
    }catch(e){report.failed.push(s.id+": "+(e.message||e))}
  }
}catch(e){report.failed.push("robot: "+(e.message||e))}
fs.writeFileSync(path.join(root,"season.json"),JSON.stringify(report,null,1)+"\n");
console.log(JSON.stringify(report));
