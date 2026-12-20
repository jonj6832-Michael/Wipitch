import { readdir, readFile, writeFile, rename, realpath } from 'node:fs/promises';
import path from 'node:path';
import { datasetAssignment } from './training-dataset.mjs';
const uuid = /^[a-f0-9-]{36}$/;
const categoryFolders={accepted:'直接接受',rejected:'取消修正','not-needed':'不需修改',adjusted:'人工調整'};
const adjustmentReasons=['','wrong-note','too-much','too-little','range-too-long','range-too-short','expression','partial','other'];
async function folder(root, asset, id) {
 if (!uuid.test(asset ?? '') || !uuid.test(id ?? '')) throw new Error('無效的記錄識別碼');
 const base = await realpath(root), location = await realpath(path.join(root, asset, id));
 if (!location.startsWith(base + path.sep)) throw new Error('資料路徑超出訓練目錄');
 return location;
}
async function reviewAt(dir) {
 try { return JSON.parse(await readFile(path.join(dir, 'review.json'), 'utf8')); }
 catch (e) { if (e.code === 'ENOENT') return { status: 'unreviewed', note: '', adjustmentReason: '', songGroup: '' }; throw e; }
}
export function trainingRecordStatistics(record) {
 const before=Array.isArray(record?.beforePoints)?record.beforePoints:[],after=Array.isArray(record?.afterPoints)?record.afterPoints:[];
 const total=Math.max(before.length,after.length),corrections=[];
 for(let index=0;index<Math.min(before.length,after.length);index++){
  const a=before[index]?.midi,b=after[index]?.midi;
  if(typeof a==='number'&&Number.isFinite(a)&&typeof b==='number'&&Number.isFinite(b))corrections.push(Math.abs(b-a)*100);
 }
 const duration=Number(record?.clip?.duration) || Math.max(0,Number(record?.clip?.end)-Number(record?.clip?.start)) || 0;
 const changed=corrections.filter(value=>value>=.5).length;
 const ordered=[...corrections].sort((a,b)=>a-b),middle=Math.floor(ordered.length/2);
 const medianCorrectionCents=ordered.length?(ordered.length%2?ordered[middle]:(ordered[middle-1]+ordered[middle])/2):0;
 return { duration,voicedRatio:total?corrections.length/total:0,changedRatio:corrections.length?changed/corrections.length:0,
  meanCorrectionCents:corrections.length?corrections.reduce((sum,value)=>sum+value,0)/corrections.length:0,
  medianCorrectionCents,maximumCorrectionCents:corrections.length?Math.max(...corrections):0 };
}
export async function trainingLibrary(root, data) {
 if(data.category){
  if(!Object.hasOwn(categoryFolders,data.category))throw new Error('無效的回饋分類');
  return trainingLibrary(path.join(root,'AI修正調整',categoryFolders[data.category]),{...data,category:undefined,internal:true});
 }
 if (data.action === 'list') {
  let assets; try { assets = await readdir(root, { withFileTypes: true }); } catch (e) { if (e.code === 'ENOENT') return { records: [] }; throw e; }
  const records = [];
  for (const asset of assets.filter(a => a.isDirectory() && uuid.test(a.name))) {
   for (const item of await readdir(path.join(root, asset.name), { withFileTypes: true })) {
    if (!item.isDirectory() || !uuid.test(item.name)) continue;
    try {
     const dir = await folder(root, asset.name, item.name);
     const record = JSON.parse(await readFile(path.join(dir, 'record.json'), 'utf8'));
     const review=await reviewAt(dir);
     records.push({ assetId: asset.name, id: item.name, name: record.asset?.name ?? asset.name,
      operation: record.operation, key: record.keySelection?.label ?? record.key?.label ?? '全部音', clip: record.clip, createdAt: record.createdAt,
      correctionKind:record.correctionKind ?? record.kind ?? 'unknown', statistics:trainingRecordStatistics(record), review, dataset:datasetAssignment(record,review) });
    } catch (e) { records.push({ assetId: asset.name, id: item.name, name: asset.name, error: '記錄無法讀取', review: { status: 'unreviewed', note: '' } }); }
   }
  }
  if(!data.internal)for(const category of Object.keys(categoryFolders)){
   const nested=await trainingLibrary(path.join(root,'AI修正調整',categoryFolders[category]),{action:'list',internal:true});
   records.push(...nested.records.map(record=>({...record,category})));
  }
  return { records: records.sort((a,b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')) };
 }
 const dir = await folder(root, data.assetId, data.id);
 if (data.action === 'review') {
  if (!['unreviewed', 'approved', 'excluded'].includes(data.status) || typeof data.note !== 'string' || data.note.length > 4000
   || !adjustmentReasons.includes(data.adjustmentReason ?? '') || typeof (data.songGroup ?? '') !== 'string' || (data.songGroup ?? '').length > 200) throw new Error('無效的審核資料');
  const review = { status: data.status, note: data.note, adjustmentReason:data.adjustmentReason ?? '', songGroup:(data.songGroup ?? '').trim(), updatedAt: new Date().toISOString() };
  await writeFile(path.join(dir, '.review.tmp'), JSON.stringify(review, null, 2));
  await rename(path.join(dir, '.review.tmp'), path.join(dir, 'review.json'));
  const record=JSON.parse(await readFile(path.join(dir,'record.json'),'utf8'));
  return { review, dataset:datasetAssignment(record,review) };
 }
 if (data.action !== 'get') throw new Error('未知操作');
 const record = JSON.parse(await readFile(path.join(dir, 'record.json'), 'utf8'));
 const media = {}, missing = [];
 for (const name of ['before.mp3', 'after.mp3', 'pitch.png', 'before.png', 'after.png']) {
  try {
   const file = await realpath(path.join(dir, name));
   if (!file.startsWith(dir + path.sep)) throw new Error('無效檔案路徑');
   media[name] = (await readFile(file)).toString('base64');
  } catch (e) { if (name.endsWith('.mp3') || Object.values(record.files ?? {}).includes(name)) missing.push(name); }
 }
 const review=await reviewAt(dir);
 return { record, media, missing, review, dataset:datasetAssignment(record,review) };
}
