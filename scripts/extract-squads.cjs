const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { createWorker, PSM } = require('../.tools/node_modules/tesseract.js');

const root = path.resolve(__dirname, '..');
const limit = Number(process.argv[2] || 0);

function wordsFromTsv(tsv) {
  return tsv.trim().split('\n').slice(1).map((line) => {
    const fields = line.split('\t');
    return {
      level: Number(fields[0]), x: Number(fields[6]), y: Number(fields[7]),
      width: Number(fields[8]), height: Number(fields[9]),
      confidence: Number(fields[10]), text: fields.slice(11).join('\t'),
    };
  }).filter((word) => word.level === 5 && word.text.trim());
}

async function main() {
  const worker = await createWorker('eng', 1, { cachePath: os.tmpdir() });
  try {
    for (const team of ['us', 'them']) {
      const directory = path.join(root, 'data/screenshots', team);
      const output = path.join(root, 'data/extracted/ocr', team);
      fs.mkdirSync(output, { recursive: true });
      const files = fs.readdirSync(directory).filter((file) => /\.png$/i.test(file)).sort();
      for (const file of limit ? files.slice(0, limit) : files) {
        const destination = path.join(output, file.replace(/\.png$/i, '.tesseract.json'));
        if (fs.existsSync(destination)) continue;
        const source = path.join(directory, file);
        await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: PSM.AUTO });
        const full = await worker.recognize(source, {}, { text: true, tsv: true });
        await worker.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: PSM.SPARSE_TEXT });
        const powers = await worker.recognize(source, {
          rectangle: { left: 328, top: 850, width: 310, height: 1075 },
        }, { text: true, tsv: true });
        const record = {
          team, source: `data/screenshots/${team}/${file}`,
          text: full.data.text, words: wordsFromTsv(full.data.tsv),
          power_text: powers.data.text, power_words: wordsFromTsv(powers.data.tsv),
        };
        fs.writeFileSync(destination, JSON.stringify(record, null, 2) + '\n');
        console.log(`${team}/${file}: ${record.power_text.trim().replace(/\n/g, ' / ')}`);
      }
    }
  } finally {
    await worker.terminate();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });