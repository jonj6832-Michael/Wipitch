export interface TrainingLibraryEntry { category?: string; assetId: string; id: string; name: string; operation?: string; key?: string; createdAt?: string; correctionKind?:string; clip?: { start: number; end: number; duration?:number }; error?: string; review: { status: string; note: string; adjustmentReason?:string; songGroup?:string }; dataset?:{songGroup:string;split:'training'|'evaluation'}; statistics?:{duration:number;voicedRatio:number;changedRatio:number;meanCorrectionCents:number;medianCorrectionCents:number;maximumCorrectionCents:number} }
export interface TrainingLibraryFilters { query:string;category:string;status:string;split:string;kind:string;reason:string;key:string;special:string;minimumCorrectionCents:number|null }
const reasonOptions=[['','尚未標記調整原因'],['wrong-note','AI 選錯音級'],['too-much','音級正確但修得太多'],['too-little','音級正確但修得太少'],['range-too-long','選區過長'],['range-too-short','選區過短'],['expression','起音、尾音或顫音不自然'],['partial','只需修改其中一部分'],['other','其他原因']] as const;
const categoryLabels:Record<string,string>={accepted:'直接接受',rejected:'取消 AI', 'not-needed':'不需修改',adjusted:'人工調整 AI'};
const kindLabels:Record<string,string>={onset:'起音',drift:'長音漂移',center:'音高中心',manual:'手動修音','manual-pitch':'手動修音',unknown:'未分類'};
export function matchesTrainingFilters(entry:TrainingLibraryEntry,filters:TrainingLibraryFilters):boolean {
 const query=filters.query.trim().toLowerCase(),stats=entry.statistics;
 const searchable=`${entry.name} ${entry.key??''} ${entry.operation??''} ${entry.review.note??''} ${entry.review.songGroup??entry.dataset?.songGroup??''} ${entry.correctionKind??''}`.toLowerCase();
 if(query&&!searchable.includes(query))return false;
 if(filters.category&&filters.category!==(entry.category??'manual'))return false;
 if(filters.status&&filters.status!==entry.review.status)return false;
 if(filters.split&&filters.split!==entry.dataset?.split)return false;
 if(filters.kind&&filters.kind!==(entry.correctionKind??'unknown'))return false;
 if(filters.reason&&filters.reason!==(entry.review.adjustmentReason??''))return false;
 if(filters.key&&filters.key!==entry.key)return false;
 if(filters.minimumCorrectionCents!==null&&(stats?.medianCorrectionCents??0)<filters.minimumCorrectionCents)return false;
 const reason=entry.review.adjustmentReason??'',duration=stats?.duration??entry.clip?.duration??Math.max(0,(entry.clip?.end??0)-(entry.clip?.start??0));
 switch(filters.special){
  case 'needs-attention':return !!entry.error||entry.review.status==='unreviewed'||(entry.category==='adjusted'&&!reason);
  case 'missing-reason':return entry.category==='adjusted'&&!reason;
  case 'wrong-note':return reason==='wrong-note';
  case 'amount-issue':return reason==='too-much'||reason==='too-little';
  case 'boundary-issue':return reason==='range-too-long'||reason==='range-too-short';
  case 'expression-issue':return reason==='expression';
  case 'partial':return reason==='partial'||!!stats&&(stats.changedRatio>0&&stats.changedRatio<.75);
  case 'large-correction':return (stats?.maximumCorrectionCents??0)>=50;
  case 'subtle-correction':return (stats?.maximumCorrectionCents??0)>0&&(stats?.meanCorrectionCents??0)<=10;
  case 'no-change':return (stats?.maximumCorrectionCents??0)<1;
  case 'short-region':return duration>0&&duration<=.1;
  case 'long-region':return duration>=3;
  case 'low-voiced':return (stats?.voicedRatio??1)<.5;
  case 'error':return !!entry.error;
  default:return true;
 }
}
async function request(data: object) {
 const config = await fetch('/__training/config');
 if (!config.ok) throw new Error('請使用本機啟動檔開啟資料庫管理');
 const { token } = await config.json();
 const response = await fetch('/__training/library', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Training-Token': token }, body: JSON.stringify(data) });
 const result = await response.json(); if (!response.ok) throw new Error(result.error ?? '讀取失敗'); return result;
}
export function installTrainingLibrary(button: HTMLElement) {
 const dialog = document.createElement('dialog'); dialog.id = 'training-library';
 dialog.setAttribute('aria-label', '訓練資料庫管理');
 dialog.innerHTML = `<div class="library-heading"><h2>訓練資料庫管理</h2><button data-close>關閉</button></div>
 <p>檢視已正式保存的記錄：灰色為修改前，藍／紅／綠為修改後。MP3 與圖片依記錄時間對應；此處不自動判定音高正確性。</p>
 <div class="library-toolbar"><input data-search type="search" placeholder="搜尋音檔、歌曲群組、Key、操作或備註" aria-label="搜尋訓練記錄"><button data-refresh>重新整理</button></div>
 <details class="library-filter-panel" open><summary>條件挑選</summary><div class="library-filter-grid">
  <label>資料來源<select data-filter="category"><option value="">全部來源</option><option value="manual">手動修音</option><option value="accepted">直接接受</option><option value="rejected">取消 AI</option><option value="not-needed">不需修改</option><option value="adjusted">人工調整 AI</option></select></label>
  <label>審核狀態<select data-filter="status"><option value="">全部狀態</option><option value="unreviewed">待審核</option><option value="approved">已認可</option><option value="excluded">已排除</option></select></label>
  <label>資料用途<select data-filter="split"><option value="">訓練集與評測集</option><option value="training">訓練集</option><option value="evaluation">評測集</option></select></label>
  <label>修正類型<select data-filter="kind"><option value="">全部類型</option><option value="onset">起音</option><option value="drift">長音漂移</option><option value="center">音高中心</option><option value="manual-pitch">手動修音</option><option value="unknown">未分類</option></select></label>
  <label>人工調整原因<select data-filter="reason"><option value="">全部原因</option>${reasonOptions.slice(1).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label>
  <label>Key<select data-filter="key"><option value="">全部 Key</option></select></label>
  <label>特殊條件<select data-filter="special"><option value="">全部資料</option><option value="needs-attention">需要處理：待審核、異常或缺原因</option><option value="missing-reason">人工調整但尚未標記原因</option><option value="wrong-note">AI 選錯音級</option><option value="amount-issue">修得太多或太少</option><option value="boundary-issue">選區過長或過短</option><option value="expression-issue">起音、尾音或顫音不自然</option><option value="partial">只修改部分曲線</option><option value="large-correction">大幅修正（最大 ≥ 50 cents）</option><option value="subtle-correction">細微修正（平均 ≤ 10 cents）</option><option value="no-change">幾乎沒有音高變化（最大 &lt; 1 cent）</option><option value="short-region">極短選區（≤ 100ms）</option><option value="long-region">長選區（≥ 3 秒）</option><option value="low-voiced">有效音高比例低於 50%</option><option value="error">資料異常</option></select></label>
  <label>中位修正至少 <span><input data-filter="minimum-correction" type="number" min="0" max="2400" step="1" placeholder="不限" aria-label="中位修正至少幾 cents"> cents</span></label>
  <button data-reset-filters type="button">清除挑選條件</button><output data-filter-result></output>
 </div></details>
 <p data-message role="status"></p><div class="library-body"><nav aria-label="訓練記錄"></nav><section data-detail>請選擇一筆記錄</section></div>`;
 document.body.appendChild(dialog);
 const message = dialog.querySelector<HTMLElement>('[data-message]')!;
 const list = dialog.querySelector('nav')!;
 const detail = dialog.querySelector<HTMLElement>('[data-detail]')!;
 const search = dialog.querySelector<HTMLInputElement>('[data-search]')!;
 const filter=(name:string)=>dialog.querySelector<HTMLSelectElement>(`[data-filter="${name}"]`)!;
 const minimumCorrection=dialog.querySelector<HTMLInputElement>('[data-filter="minimum-correction"]')!;
 const filterResult=dialog.querySelector<HTMLOutputElement>('[data-filter-result]')!;
 let entries: TrainingLibraryEntry[] = [], revision = 0;
 const urls: string[] = [];
 function release() { detail.querySelectorAll('audio').forEach(audio => audio.pause()); urls.splice(0).forEach(url => URL.revokeObjectURL(url)); }
 function mediaUrl(encoded: string, type: string) {
  const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type })); urls.push(url); return url;
 }
 function text(tag: string, value: string, parent: HTMLElement = detail) { const el = document.createElement(tag); el.textContent = value; parent.appendChild(el); return el; }
 async function select(entry: TrainingLibraryEntry) {
  const current = ++revision; release(); detail.replaceChildren(); text('p', '讀取記錄…');
  try {
   const data = await request({ action: 'get', assetId: entry.assetId, id: entry.id, category: entry.category });
   if (current !== revision || !dialog.open) return;
   detail.replaceChildren();
   const record = data.record;
   text('h3', entry.name);
   text('p', `${record.operation ?? '手動修音'} · Key：${record.keySelection?.label ?? record.key?.label ?? '全部音'} · ${record.clip?.start?.toFixed(3)}～${record.clip?.end?.toFixed(3)} 秒`);
   text('p', `記錄：${entry.id} · ${record.createdAt ?? ''}`);
   const audioRow = text('div', ''); audioRow.className = 'library-audio';
   for (const [file, label] of [['before.mp3', '修改前聲音'], ['after.mp3', '修改後聲音']]) {
    const box = text('div', '', audioRow); text('h4', label, box);
    if (data.media[file]) { const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = mediaUrl(data.media[file], 'audio/mpeg');
     audio.addEventListener('play', () => detail.querySelectorAll('audio').forEach(other => { if (other !== audio) other.pause(); })); box.appendChild(audio); }
    else text('p', '缺少音訊', box);
   }
   for (const file of ['pitch.png', 'before.png', 'after.png']) if (data.media[file]) {
    text('h4', file === 'pitch.png' ? '修改前後音高疊圖' : file === 'before.png' ? '修改前音高圖' : '修改後音高圖');
    const img = document.createElement('img'); img.alt = file; img.src = mediaUrl(data.media[file], 'image/png'); detail.appendChild(img);
   }
   if (record.image) text('p', `圖片時間：${record.image.start ?? record.clip.start}～${record.image.end ?? record.clip.end} 秒；音訊時間從 ${record.clip.start} 秒開始。`);
   text('p', `歌曲群組：${data.dataset.songGroup} · ${data.dataset.split==='evaluation'?'評測集':'訓練集'}`);
   if(entry.statistics)text('p',`條件摘要：${kindLabels[entry.correctionKind??'unknown']??entry.correctionKind} · 中位修正 ${entry.statistics.medianCorrectionCents.toFixed(1)} cents · 最大 ${entry.statistics.maximumCorrectionCents.toFixed(1)} cents · 平均 ${entry.statistics.meanCorrectionCents.toFixed(1)} cents · 修改曲線 ${(entry.statistics.changedRatio*100).toFixed(0)}% · 有效音高 ${(entry.statistics.voicedRatio*100).toFixed(0)}%`);
   if (data.missing.length) text('p', `檔案不完整：${data.missing.join('、')}`);
   const table = document.createElement('table'); table.innerHTML = '<thead><tr><th>y 像素</th><th>音名</th><th>MIDI</th><th>Hz</th></tr></thead>';
   const body = document.createElement('tbody');
   for (const row of record.image?.rows ?? []) { const tr = document.createElement('tr'); for (const value of [Number(row.y).toFixed(1), row.note, row.midi, Number(row.frequencyHz).toFixed(2)]) { const td = document.createElement('td'); td.textContent = String(value); tr.appendChild(td); } body.appendChild(tr); }
   table.appendChild(body); detail.appendChild(table);
   const statusLabel = text('label', '訓練審核狀態 ');
   const status = document.createElement('select');
   for (const [value, label] of [['unreviewed','尚未審核'],['approved','認可作為訓練參考'],['excluded','排除訓練']]) status.add(new Option(label, value));
   status.value = data.review.status; statusLabel.appendChild(status);
   const reasonLabel=text('label','人工調整原因 ');
   const reason=document.createElement('select');for(const [value,label] of reasonOptions)reason.add(new Option(label,value));reason.value=data.review.adjustmentReason??'';reasonLabel.appendChild(reason);
   const groupLabel=text('label','歌曲隔離群組 ');const songGroup=document.createElement('input');songGroup.type='text';songGroup.maxLength=200;songGroup.value=data.review.songGroup||data.dataset.songGroup;songGroup.setAttribute('aria-label','歌曲隔離群組');groupLabel.appendChild(songGroup);
   text('p','相同歌曲的所有素材請使用相同群組；群組會固定分配到訓練集或評測集。');
   const note = document.createElement('textarea'); note.placeholder = '記錄這次修正的原因或聽感'; note.setAttribute('aria-label', '修正經驗備註'); note.maxLength = 4000; note.value = data.review.note; detail.appendChild(note);
   const save = document.createElement('button'); save.textContent = '儲存審核與備註'; detail.appendChild(save);
   save.addEventListener('click', async () => { if(entry.category==='adjusted'&&status.value==='approved'&&!reason.value){message.textContent='認可人工調整資料前，請先標記調整原因';return;} save.disabled = true; try { const result=await request({ action:'review', assetId:entry.assetId, id:entry.id, category:entry.category, status:status.value, note:note.value, adjustmentReason:reason.value, songGroup:songGroup.value }); entry.review = result.review;entry.dataset=result.dataset; renderList(); message.textContent = `審核、原因與歌曲群組已保存；此筆目前屬於${result.dataset.split==='evaluation'?'評測集':'訓練集'}`; } catch(e) { message.textContent = String(e); } finally { save.disabled = false; } });
   const extra = document.createElement('details'); text('summary', '詳細對應資料（含選取範圍、Key 與逐點音高）', extra); text('pre', JSON.stringify(record, null, 2), extra); detail.appendChild(extra);
  } catch(e) { if (current === revision) { detail.replaceChildren(); text('p', `讀取失敗：${String(e)}`); } }
 }
 function readFilters():TrainingLibraryFilters {
  const correction=minimumCorrection.value.trim()===''?null:Number(minimumCorrection.value);
  return {query:search.value,category:filter('category').value,status:filter('status').value,split:filter('split').value,
   kind:filter('kind').value,reason:filter('reason').value,key:filter('key').value,special:filter('special').value,
   minimumCorrectionCents:correction!==null&&Number.isFinite(correction)?Math.max(0,correction):null};
 }
 function populateKeys(){
  const select=filter('key'),current=select.value;
  const keys=[...new Set(entries.map(entry=>entry.key).filter((value):value is string=>!!value))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
  select.replaceChildren(new Option('全部 Key',''),...keys.map(key=>new Option(key,key)));select.value=keys.includes(current)?current:'';
 }
 function renderList() {
  list.replaceChildren(); const visible=entries.filter(entry=>matchesTrainingFilters(entry,readFilters()));
  filterResult.textContent=`列出 ${visible.length} / ${entries.length} 筆`;
  if(!visible.length){const empty=document.createElement('p');empty.className='library-empty';empty.textContent='沒有符合目前條件的記錄';list.appendChild(empty);return;}
  for (const entry of visible) {
   const reasonLabel=reasonOptions.find(([value])=>value===(entry.review.adjustmentReason??''))?.[1];
   const summary=entry.statistics?` · 中位 ${entry.statistics.medianCorrectionCents.toFixed(0)}¢ · 修改 ${(entry.statistics.changedRatio*100).toFixed(0)}%`:'';
   const item = document.createElement('button'); item.textContent = `${entry.category ? `[${categoryLabels[entry.category]??entry.category}] ` : '[手動修音] '}${entry.name}\n${entry.key ?? ''} · ${kindLabels[entry.correctionKind??'unknown']??entry.correctionKind} · ${entry.clip?.start?.toFixed(2) ?? '?'}s${summary}\n${entry.dataset?.split==='evaluation'?'評測集':'訓練集'} · ${({ approved:'已認可', excluded:'已排除', unreviewed:'待審核' } as Record<string,string>)[entry.review.status] ?? '待審核'}${entry.review.adjustmentReason?` · ${reasonLabel}`:''}${entry.error ? ' · 資料異常' : ''}`;
   item.addEventListener('click', () => { void select(entry); }); list.appendChild(item);
  }
 }
 async function refresh() { message.textContent = '讀取資料庫…'; try { entries = (await request({ action:'list' })).records; populateKeys();renderList(); message.textContent = entries.length ? `共 ${entries.length} 筆正式記錄，可使用條件交叉挑選特殊案例` : '尚無正式記錄，請先匯出 WAV 將暫存資料搬入資料庫'; } catch(e) { message.textContent = String(e); } }
 search.addEventListener('input', renderList);
 dialog.querySelectorAll<HTMLElement>('[data-filter]').forEach(control=>control.addEventListener(control instanceof HTMLInputElement?'input':'change',renderList));
 dialog.querySelector('[data-reset-filters]')!.addEventListener('click',()=>{search.value='';for(const name of ['category','status','split','kind','reason','key','special'])filter(name).value='';minimumCorrection.value='';renderList();});
 dialog.querySelector('[data-refresh]')!.addEventListener('click', () => { void refresh(); });
 dialog.querySelector('[data-close]')!.addEventListener('click', () => dialog.close());
 dialog.addEventListener('close', () => { revision++; release(); detail.replaceChildren(); });
 window.addEventListener('wipitch-training-committed', () => { if (dialog.open) void refresh(); });
 button.addEventListener('click', () => { dialog.showModal(); void refresh(); });
}
