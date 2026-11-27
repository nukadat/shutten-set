(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.KitCore=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const MAX_ROWS=500,MAX_FILE_BYTES=1024*1024,MAX_CSV_CHARS=MAX_FILE_BYTES,MAX_FIELD_VALUE=1000000;
  const fields=['id','name','price','carried','sold'];
  function text(v){return String(v==null?'':v).trim();}
  function validateRows(rows,{allowBlank=false}={}){
    const errors=[],normalized=[],ids=new Set();
    if(!Array.isArray(rows))return {rows:[],errors:['JSON商品一覧は配列である必要があります。']};
    if(rows.length>MAX_ROWS)return {rows:[],errors:[`商品数は${MAX_ROWS}件までです。`]};
    rows.forEach((source,index)=>{const n=index+1,r={};fields.forEach(k=>r[k]=text(source&&source[k]));if(allowBlank&&Object.values(r).every(v=>!v))return;
      if(!r.id)errors.push(`${n}行目: IDが空です。`);else if(ids.has(r.id))errors.push(`${n}行目: ID「${r.id}」が重複しています。`);else ids.add(r.id);
      if(!r.name)errors.push(`${n}行目: 商品名が空です。`);if(r.name.length>120)errors.push(`${n}行目: 商品名は120文字までです。`);
      for(const key of ['price','carried','sold']){if(!/^\d+$/.test(r[key]))errors.push(`${n}行目: ${keyLabel(key)}は0以上の整数で入力してください。`);else if(!Number.isSafeInteger(Number(r[key]))||Number(r[key])>MAX_FIELD_VALUE)errors.push(`${n}行目: ${keyLabel(key)}は${MAX_FIELD_VALUE.toLocaleString('ja-JP')}以下で入力してください。`);}
      if(r.id.length>40)errors.push(`${n}行目: IDは40文字までです。`);
      if(r.name&&r.name.length<=120&&['price','carried','sold'].every(k=>/^\d+$/.test(r[k])&&Number.isSafeInteger(Number(r[k]))&&Number(r[k])<=MAX_FIELD_VALUE))normalized.push({id:r.id,name:r.name,price:Number(r.price),carried:Number(r.carried),sold:Number(r.sold)});
    });return {rows:normalized,errors};
  }
  function keyLabel(k){return {price:'税込単価',carried:'持込数',sold:'販売数'}[k]||k;}
  function rowMath(row){const remainingRaw=row.carried-row.sold,revenueRaw=row.price*row.sold,remaining=Number.isSafeInteger(remainingRaw)?remainingRaw:null,revenue=Number.isSafeInteger(revenueRaw)?revenueRaw:null,issues=[];if(!Number.isSafeInteger(row.price)||row.price<0||row.price>MAX_FIELD_VALUE)issues.push(`税込単価は0〜${MAX_FIELD_VALUE.toLocaleString('ja-JP')}の整数ではありません`);if(!Number.isSafeInteger(row.carried)||row.carried<0||row.carried>MAX_FIELD_VALUE)issues.push(`持込数は0〜${MAX_FIELD_VALUE.toLocaleString('ja-JP')}の整数ではありません`);if(!Number.isSafeInteger(row.sold)||row.sold<0||row.sold>MAX_FIELD_VALUE)issues.push(`販売数は0〜${MAX_FIELD_VALUE.toLocaleString('ja-JP')}の整数ではありません`);if(row.sold>row.carried)issues.push('販売数が持込数を超えています');if(remaining===null||revenue===null)issues.push('残数または売上が安全整数の範囲を超えています');return {remaining,revenue,valid:issues.length===0,issues};}
  function addSafe(a,b){if(a===null)return null;const exact=BigInt(a)+BigInt(b);if(exact>BigInt(Number.MAX_SAFE_INTEGER)||exact<BigInt(Number.MIN_SAFE_INTEGER))return null;return Number(exact);}
  function totals(rows){let sold=0,remaining=0,revenue=0,invalid=0;const overflow=[];rows.forEach(r=>{const m=rowMath(r);if(!m.valid){invalid++;return;}for(const key of ['sold','remaining','revenue']){const value=key==='sold'?r.sold:key==='remaining'?m.remaining:m.revenue;const next=addSafe(({sold,remaining,revenue})[key],value);if(next===null){if(!overflow.includes(key))overflow.push(key);if(key==='sold')sold=null;else if(key==='remaining')remaining=null;else revenue=null;}else if(key==='sold')sold=next;else if(key==='remaining')remaining=next;else revenue=next;}});return {sold,remaining,revenue,invalid,overflow};}
  function parseCsv(input){if(typeof input!=='string')throw Error('CSVを読み込めません。');let s=input.replace(/^\uFEFF/,'');if(s.length>MAX_CSV_CHARS)throw Error(`CSVは${MAX_CSV_CHARS.toLocaleString()}文字までです。`);const rows=[];let row=[],cell='',quoted=false;
    for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){cell+='"';i++;}else if(c==='"')quoted=false;else cell+=c;continue;}if(c==='"'){if(cell.length)throw Error(`CSVの${i+1}文字目: 引用符の位置が不正です。`);quoted=true;}else if(c===','){row.push(cell);cell='';}else if(c==='\n'||c==='\r'){if(c==='\r'&&s[i+1]==='\n')i++;row.push(cell);rows.push(row);row=[];cell='';}else cell+=c;}
    if(quoted)throw Error('CSVの引用符が閉じていません。');if(cell.length||row.length){row.push(cell);rows.push(row);}while(rows.length&&rows[rows.length-1].every(v=>v===''))rows.pop();if(!rows.length)throw Error('CSVにデータがありません。');const header=rows.shift().map((v,i)=>i===0?v.toLowerCase().replace(/^\uFEFF/,''):v.toLowerCase());if(header.join(',')!==fields.join(','))throw Error('CSVヘッダーは id,name,price,carried,sold の順にしてください。');if(rows.length>MAX_ROWS)throw Error(`商品数は${MAX_ROWS}件までです。`);if(rows.some(r=>r.length!==fields.length))throw Error('CSVの列数が5列ではない行があります。');return validateRows(rows.map(r=>Object.fromEntries(fields.map((k,i)=>[k,r[i]]))));
  }
  function csvCell(v){let s=String(v==null?'':v);if(/^[\s\u0000-\u001f]*[=+@-]/.test(s))s="'"+s;if(/[",\r\n]/.test(s))s='"'+s.replace(/"/g,'""')+'"';return s;}
  function toCsv(rows){return '\uFEFF'+[fields.join(','),...rows.map(r=>fields.map(k=>csvCell(r[k])).join(','))].join('\r\n');}
  function validateBackup(raw){if(!raw||raw.version!==1||!Array.isArray(raw.products))return {rows:[],errors:['JSON形式またはバージョンが対応していません。']};return validateRows(raw.products);}
  function addRows(current,incoming){const result=validateRows([...current,...incoming]);return result;}
  function commitImport(current,incoming,confirmed){if(!confirmed)return {cancelled:true,rows:current,errors:[]};const result=addRows(current,incoming);return {...result,cancelled:false};}
  function replaceWithDemo(current,demo,confirmed){if(!confirmed)return {cancelled:true,rows:current,errors:[]};const result=validateRows(demo);return {...result,cancelled:false};}
  function printIssues(rows){return rows.flatMap(row=>{const issues=rowMath(row).issues;return issues.length?[`${row.id}: ${issues.join('、')}`]:[];});}
  function applyPrintGuard(classList,errorNode,rows){const issues=printIssues(rows),blocked=issues.length>0;classList.toggle('print-blocked',blocked);errorNode.textContent=blocked?`入力にエラーがあるため印刷できません\n${issues.join('\n')}`:'';return {blocked,issues};}
  function makeId(rows){const taken=new Set(rows.map(r=>r.id));for(let i=1;i<=MAX_ROWS+1;i++){const id='P'+String(i).padStart(3,'0');if(!taken.has(id))return id;}return '';}
  return {MAX_ROWS,MAX_FILE_BYTES,MAX_CSV_CHARS,MAX_FIELD_VALUE,fields,validateRows,rowMath,totals,parseCsv,toCsv,validateBackup,addRows,commitImport,replaceWithDemo,printIssues,applyPrintGuard,makeId};
});
