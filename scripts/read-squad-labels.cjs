const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const sharp = require('../.tools/node_modules/sharp');
const { createWorker, PSM } = require('../.tools/node_modules/tesseract.js');

const root = path.resolve(__dirname, '..');
const limit = Number(process.argv[2] || 0);

async function labelImage(source, rectangle) {
  return sharp(source).extract(rectangle).grayscale().threshold(230).negate()
    .resize({ width: rectangle.width * 2 }).png().toBuffer();
}

async function main() {
  const worker = await createWorker('eng+jpn', 1, { cachePath: os.tmpdir() });
  await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE });
  try {
    for (const team of ['us', 'them']) {
      const directory = path.join(root, 'data/extracted/ocr', team);
      const files = fs.readdirSync(directory).filter((file) => file.endsWith('.tesseract.json')).sort();
      for (const [index, file] of files.entries()) {
        if (limit && index >= limit) break;
        const destination = path.join(directory, file.replace('.tesseract.json', '.labels.json'));
        if (fs.existsSync(destination)) continue;
        const record = JSON.parse(fs.readFileSync(path.join(directory, file)));
        const source = path.join(root, record.source);
        const powers = record.power_words.filter((word) => /^[\d,]+$/.test(word.text) && word.text.includes(',') && word.text.replace(/,/g, '').length >= 8);
        const labels = [];
        for (const power of powers) {
          const rectangle = { left: 85, top: power.y - 133, width: 820, height: 80 };
          const image = await labelImage(source, rectangle);
          const result = await worker.recognize(image);
          labels.push({ power_text: power.text, power_y: power.y, text: result.data.text.trim(), confidence: result.data.confidence });
        }
        const header = await worker.recognize(await labelImage(source, { left: 330, top: 465, width: 670, height: 75 }));
        const total = await worker.recognize(await labelImage(source, { left: 735, top: 750, width: 350, height: 70 }));
        const output = { team, source: record.source, stronghold_header: header.data.text.trim(), total_text: total.data.text.trim(), labels };
        fs.writeFileSync(destination, JSON.stringify(output, null, 2) + '\n');
        console.log(`${team}/${path.basename(record.source)}: ${output.stronghold_header}; total ${output.total_text}; ${labels.map((label) => label.text + ' = ' + label.power_text).join(' | ')}`);
      }
    }
  } finally { await worker.terminate(); }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });