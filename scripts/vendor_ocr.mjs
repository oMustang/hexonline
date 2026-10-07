import {mkdir,copyFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'public/ocr');await mkdir(out,{recursive:true});
for(const [from,to] of [
 ['tesseract.js/dist/tesseract.min.js','tesseract.min.js'],['tesseract.js/dist/worker.min.js','worker.min.js'],['tesseract.js/LICENSE.md','LICENSE-tesseract.md'],['tesseract.js-core/LICENSE','LICENSE-core.txt'],['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz'],
 ...['tesseract-core','tesseract-core-simd','tesseract-core-lstm','tesseract-core-simd-lstm'].map(n=>['tesseract.js-core/'+n+'.wasm.js',n+'.wasm.js'])])await copyFile(path.join(root,'node_modules',from),path.join(out,to));
console.log('Vendored local OCR runtime and English language data');
