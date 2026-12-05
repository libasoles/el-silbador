// Análisis métrico adaptado de verso-y-raíz/lab.html.
const vowels = 'aeiouáéíóúü';
const isV = c => vowels.includes(c);
const strong = c => 'aeoáéó'.includes(c);
const weakAccent = c => 'íú'.includes(c);
const onsets = new Set(['bl','br','cl','cr','dr','fl','fr','gl','gr','pl','pr','tr','ch','ll','rr','tl','qu','gu']);
const unstressed = new Set(['el','la','los','las','un','una','unos','unas','me','te','se','lo','le','nos','os','les','mi','mis','tu','tus','su','sus','de','del','a','al','en','con','por','sin','y','o','u','ni','que','si']);
export function wordInfo(raw) {
 const word = raw.toLocaleLowerCase('es').normalize('NFC');
 if (!/^[a-záéíóúüñ]+$/i.test(word)) return null;
 const chars = [...word];
 const vocal = i => isV(chars[i]) && !(chars[i]==='u' && i>0 && 'qg'.includes(chars[i-1]) && 'eéií'.includes(chars[i+1]||' ')) || (chars[i]==='y' && i===chars.length-1);
 const nuclei=[];
 for(let i=0;i<chars.length;i++) {
  if(!vocal(i)) continue;
  const previous=nuclei.at(-1);
  if(previous && (i===previous.end+1 || (i===previous.end+2 && chars[i-1]==='h'))) {
   const a=chars[previous.end],b=chars[i];
   if(!weakAccent(a)&&!weakAccent(b)&&!(strong(a)&&strong(b))&&a!==b) {previous.end=i;continue;}
  }
  nuclei.push({start:i,end:i});
 }
 if(!nuclei.length) return null;
 const cuts=[0];
 for(let i=1;i<nuclei.length;i++) {
  const prev=nuclei[i-1], next=nuclei[i];
  const gap=word.slice(prev.end+1,next.start);
  let cut=next.start;
  if(gap.length===1) cut=prev.end+1;
  else if(gap.length>=2) cut=next.start-(onsets.has(gap.slice(-2))?2:1);
  cuts.push(cut);
 }
 cuts.push(word.length);
 const syllables=cuts.slice(0,-1).map((c,i)=>word.slice(c,cuts[i+1]));
 let stress=syllables.findIndex(s=>/[áéíóú]/.test(s));
 if(stress<0) stress=syllables.length===1?0:Math.max(0,syllables.length-(/[aeiouü]$|[aeiouü][ns]$/.test(word)?2:1));
 const distance=syllables.length-stress;
 const type=syllables.length===1?'monosílaba':distance===1?'aguda':distance===2?'grave':distance===3?'esdrújula':'sobresdrújula';
 const special=word.endsWith('mente')&&word.length>5;
 const base=special?wordInfo(word.slice(0,-5)):null;
 const stresses=special&&base?[base.stress,syllables.length-2]:[stress];
 return {word,syllables,stress,stresses,type,tonic:!unstressed.has(word),special};
}
// Hiatos de dos vocales abiertas distintas (tra·or, po·e·ta, le·ón): suelen leerse como una sola sílaba (sinéresis).
const openBase = c => c.normalize('NFD')[0];
const openHiatus = (a, b) => 'aeoáéó'.includes(a.at(-1)) && 'aeoáéó'.includes(b[0]) && openBase(a.at(-1)) !== openBase(b[0]);
// «synaeresis» puede ser true (sólo «extraordinaria») o un objeto con has(clave): las sinéresis elegidas, con clave palabra#sílaba.
export function scan(text, disabled=new Set(), synaeresis=false) {
 const words=[...text.matchAll(/[a-záéíóúüñ]+/gi)].map(m=>{const w=wordInfo(m[0]);if(w)w.index=m.index;return w;}).filter(Boolean);
 if(synaeresis===true)for(const w of words)if(w.word==='extraordinaria'){w.syllables=['ex','traor','di','na','ria'];w.stress=3;w.stresses=[3];}
 const groups=[], joins=[], hiatus=[]; let total=0;
 words.forEach((w,wi)=>w.syllables.forEach((s,si)=>{
  const item={text:s,tonic:w.stresses.includes(si)&&w.tonic,wi,si};
  const prev=words[wi-1];let key;
  // Una «y» final tras vocal (voy, hoy, muy) pasa a la sílaba siguiente como consonante: vo·ya, no voy‿a.
  const canJoin=si===0&&prev&&/[aeiouáéíóúüy]$/.test(prev.word)&&!/[aeiouáéíóúü]y$/.test(prev.word)&&(/^h?[aeiouáéíóúü]/.test(w.word)||w.word==='y');
  if(canJoin){key=prev.word+'|'+w.word;joins.push({id:wi,key,label:prev.syllables.at(-1)+'‿'+s,active:!disabled.has(wi,key)});}
  const hKey=`${w.word}#${si}`,canMerge=si>0&&openHiatus(w.syllables[si-1],s),merged=canMerge&&typeof synaeresis==='object'&&!!synaeresis&&synaeresis.has(hKey);
  if(canMerge)hiatus.push({id:wi,si,key:hKey,label:w.syllables[si-1]+'‿'+s,active:merged});
  if(merged||(canJoin&&!disabled.has(wi,key))) groups.at(-1).push(item);
  else groups.push([item]);
  total++;
 }));
 const last=words.at(-1);
 // Una sinéresis después del último acento acorta el final: héroe (hé·ro·e) se lee grave.
 const after=last?last.syllables.length-last.stress-hiatus.filter(h=>h.id===words.length-1&&h.active&&h.si>last.stress).length:0;
 const adjustment=!last||last.special?0:after<=1?1:after===2?0:-1;
 return {words,groups,joins,hiatus,total,adjustment,count:groups.length+adjustment,last};
}

// Lectura aproximada rioplatense: seseo y yeísmo; no reemplaza el oído.
export const plain=s=>s.replaceAll('ñ','~').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('~','ñ');
export function rhymeOf(raw,kind='consonante',distincion=false){
 const w=typeof raw==='string'?wordInfo(raw):raw;
 if(!w)return null;
 const syllable=w.syllables[w.stress];
 const nuclei=[...syllable.matchAll(/[aeiouáéíóúüy]/g)];
 const vowel=nuclei.find(m=>/[áéíóú]/.test(m[0]))||nuclei.find(m=>/[aeo]/.test(m[0]))||nuclei.at(-1);
 if(!vowel)return null;
 const tail=syllable.slice(vowel.index)+w.syllables.slice(w.stress+1).join('');
 let sound=plain(tail).replace(/qu/g,'k').replace(/gu(?=[ei])/g,'g').replace(/g(?=[ei])/g,'j').replace(/ch/g,'§').replace(/ll/g,'y').replace(/h/g,'').replace(/c(?=[ei])|z/g,distincion?'θ':'s').replace(/c/g,'k').replace(/v/g,'b');
 if(kind==='asonante'){
  const syllables=[syllable.slice(vowel.index),...w.syllables.slice(w.stress+1)];
  const selected=syllables.length>2?[syllables[0],syllables.at(-1)]:syllables;
  sound=selected.map(s=>{s=plain(s).replace(/qu/g,'q').replace(/gu(?=[ei])/g,'g');return s.match(/[aeo]/)?.[0]||s.match(/[iuy]/)?.[0]?.replace('y','i')||'';}).join('');
 }
 return {key:sound,tail,word:w.word,syllables:[syllable.slice(vowel.index),...w.syllables.slice(w.stress+1)],type:w.type};
}

// Las tildes que casi nunca se escriben en un borrador se restauran sólo para leer el verso: la palabra sin tilde no existe.
const tildeless=new Map('jamás además atrás detrás quizás también después adiós así aquí allí ahí allá acá canción corazón razón pasión emoción ilusión tradición oración reunión rincón región fogón malón balcón perdón ladrón camión estación nación versión sensación visión decisión día días tía tías mía mías mío míos vía vías guía guías lío río ríos frío fría frías fríos vacío vacía vacías ríe sonríe sonrío oído oídos país países raíz raíces maíz baúl ataúd poesía alegría melodía armonía energía compañía fantasía melancolía agonía sinfonía biografía geografía travesía osadía cortesía bahía policía valentía cobardía hipocresía filosofía teoría ironía sabiduría simpatía tenía venía decía podía quería sabía vivía sentía salía veía creía leía caía oía reía habría podría tendría vendría haría diría iría estaría'.split(' ').map(w=>[plain(w),w]));
// Una palabra sin tilde que termina en «on» casi siempre es aguda escrita sin tilde (chabón, melocotón); lo grave en «-on» no existe salvo nombres propios.
const graveOn=new Set(['jason','newton','aaron']);
const guessOn=k=>/^[a-zñ]{2,}on$/.test(k)&&!graveOn.has(k);
// Terminaciones que casi siempre llevan tilde en la í (brujerías, geografía). Otras en «-ia» son diptongo (historia, gracia): ahí no se puede saber sin la palabra.
const guessIa=k=>/^[a-zñ]+(er|log|graf|fon|nom)ias?$/.test(k);
export const restoreTilde=text=>text.replace(/[a-záéíóúüñ]+/gi,w=>{const k=w.toLowerCase();return tildeless.get(k)||(guessOn(k)?w.slice(0,-2)+(w.endsWith('ON')?'ÓN':'ón'):guessIa(k)?w.replace(/ia(s?)$/i,(m,z)=>'ía'+z):w);});

// Mide cada verso y agrupa los finales que riman; solo informa, no corrige ni exige nada.
export function detectVerses(text,readLine=scan,distincion=false){
 // Una línea en blanco separa estrofas: cada verso recuerda la suya.
 let stanza=0,gap=false;
 const lines=[];
 for(const raw of text.split(/\r?\n/)){const line=raw.trim();if(!line){gap=lines.length>0;continue;}if(gap){stanza++;gap=false;}lines.push({line,stanza});}
 const rows=lines.map(({line,stanza})=>{
  const reading=readLine(line),last=reading.last;
  // La tónica se ubica en el texto tal como se escribió: la lectura con tildes restauradas conserva los mismos índices.
  const stress=last&&last.tonic?last.stresses.at(-1):-1,start=stress<0?0:last.index+last.syllables.slice(0,stress).join('').length;
  const rhymeStart=last?last.index+last.syllables.slice(0,last.stress).join('').length:0;
  const rhymeTonic=last?{start:rhymeStart,end:rhymeStart+last.syllables[last.stress].length}:null;
  return {line,stanza,rhymeTonic,count:reading.words.length?reading.count:0,pronounced:reading.groups.length,cons:last&&rhymeOf(last,'consonante',distincion)?.key,ason:last&&rhymeOf(last,'asonante')?.key,letter:'—',consLetter:'—',kind:'',tonic:stress<0?null:[start,start+last.syllables[stress].length]};
 });
 const groups=new Map();
 rows.forEach((r,i)=>{if(r.ason)groups.set(r.ason,[...(groups.get(r.ason)||[]),i]);});
 let next=0;
 for(const i of rows.keys()){
  const members=groups.get(rows[i].ason);
  if(!members||members.length<2||rows[i].letter!=='—')continue;
  const letter=String.fromCharCode(97+next++%26),kind=members.every(j=>rows[j].cons===rows[i].cons)?'consonante':'asonante';
  members.forEach(j=>{rows[j].letter=letter;rows[j].kind=kind;});
 }
 // Solo para reconocer formas: la rima consonante separa familias que la asonancia fusiona.
 const byCons=new Map();
 rows.forEach((r,i)=>{if(r.cons)byCons.set(r.cons,[...(byCons.get(r.cons)||[]),i]);});
 next=0;
 for(const r of rows){
  const members=byCons.get(r.cons);
  if(!members||members.length<2||r.consLetter!=='—')continue;
  const letter=String.fromCharCode(97+next++%26);
  members.forEach(j=>{rows[j].consLetter=letter;});
 }
 return rows;
}
