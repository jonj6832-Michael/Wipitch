import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const functionLayers = ['src/analysis', 'src/application', 'src/engine', 'src/model', 'src/training'];
const forbidden = [
	[/from\s+['"][^'"]*\/(?:ui|view)\//, '功能層不得匯入 UI／View'],
	[/document\.createElement\s*\(\s*['"]canvas['"]/, '功能層不得建立 Canvas'],
	[/\.getContext\s*\(\s*['"]2d['"]/, '功能層不得取得 2D 繪圖環境'],
	[/\.(?:fillRect|strokeRect|clearRect|fillText|strokeText|drawImage)\s*\(/, '功能層不得呼叫 Canvas 繪圖'],
	[/\.(?:textContent|innerHTML|hidden)\s*=/, '功能層不得直接更新顯示內容'],
	[/\.classList\.(?:add|remove|toggle)\s*\(/, '功能層不得直接改變顯示樣式'],
];

async function sourceFiles(directory) {
	const entries = await readdir(path.join(root, directory), { withFileTypes: true });
	const files = [];
	for (const entry of entries) {
		const relative = path.join(directory, entry.name);
		if (entry.isDirectory()) files.push(...await sourceFiles(relative));
		else if (/\.tsx?$/.test(entry.name)) files.push(relative);
	}
	return files;
}

const failures = [];
for (const layer of functionLayers) {
	for (const file of await sourceFiles(layer)) {
		const source = await readFile(path.join(root, file), 'utf8');
		for (const [pattern, message] of forbidden) {
			if (pattern.test(source)) failures.push(`${file}: ${message}`);
		}
	}
}

if (failures.length) {
	console.error(['UI 分層檢查失敗：', ...failures.map(item => `- ${item}`)].join('\n'));
	process.exit(1);
}
console.log(`PASS: ${functionLayers.length} 個功能層沒有 DOM 顯示、Canvas 繪圖或 UI／View 反向依賴`);
