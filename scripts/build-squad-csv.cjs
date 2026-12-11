const fs = require('node:fs');
const path = require('node:path');
const sharp = require('../.tools/node_modules/sharp');

const root = path.resolve(__dirname, '..');
const outputDirectory = path.join(root, 'data/extracted');
const correctionsPath = path.join(outputDirectory, 'corrections.json');
const corrections = fs.existsSync(correctionsPath) ? JSON.parse(fs.readFileSync(correctionsPath)) : {};

async function countIcons(source, rectangle, kind) {
  const { data, info } = await sharp(source).extract(rectangle).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = new Uint8Array(info.width * info.height);
  for (let pixel = 0; pixel < mask.length; pixel++) {
    const offset = pixel * info.channels;
    const [red, green, blue] = data.subarray(offset, offset + 3);
    mask[pixel] = kind === 'heart'
      ? Number(red > 230 && green < 140 && blue < 150)
      : Number(red > 220 && green > 195 && blue < 115);
  }
  const components = [];
  for (let pixel = 0; pixel < mask.length; pixel++) {
    if (!mask[pixel]) continue;
    const queue = [pixel];
    mask[pixel] = 0;
    let area = 0;
    let minimumX = info.width;
    let maximumX = 0;
    let minimumY = info.height;
    let maximumY = 0;
    for (let next = 0; next < queue.length; next++) {
      const current = queue[next];
      const column = current % info.width;
      const row = Math.floor(current / info.width);
      area++;
      minimumX = Math.min(minimumX, column);
      maximumX = Math.max(maximumX, column);
      minimumY = Math.min(minimumY, row);
      maximumY = Math.max(maximumY, row);
      const neighbors = [];
      if (column > 0) neighbors.push(current - 1);
      if (column < info.width - 1) neighbors.push(current + 1);
      if (row > 0) neighbors.push(current - info.width);
      if (row < info.height - 1) neighbors.push(current + info.width);
      for (const neighbor of neighbors) {
        if (mask[neighbor]) { mask[neighbor] = 0; queue.push(neighbor); }
      }
    }
    if (area >= 100 && maximumX - minimumX >= 14 && maximumY - minimumY >= 14) {
      components.push({ area, x: minimumX, y: minimumY, width: maximumX - minimumX + 1, height: maximumY - minimumY + 1 });
    }
  }
  return components.length;
}

function parseLabel(text) {
  const cleaned = text.replace(/^\d+[ .]*/, '').replace(/^[^\w\[\u3000-\u9fff]+/, '');
  const match = cleaned.match(/^(.*?)['’]?\s*(?:s\s*)?Squad\s*([12])/i);
  if (!match) return { player: cleaned, squad: '', uncertain: true };
  return {
    player: match[1].replace(/['’]\s*s\s*$/i, '').replace(/['’]\s*$/, '').trim(),
    squad: Number(match[2]), uncertain: false,
  };
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function powerOrderIssues(squads) {
  const ordered = [...squads].sort((left, right) => left.slot - right.slot);
  return ordered.slice(1).flatMap((current, index) => {
    const previous = ordered[index];
    return current.power >= previous.power
      ? [{ previous_slot: previous.slot, previous_power: previous.power, slot: current.slot, power: current.power }]
      : [];
  });
}

async function main() {
  const rows = [];
  const validation = [];
  const reviewDirectory = path.join(root, '.tools/review');
  fs.mkdirSync(reviewDirectory, { recursive: true });
  for (const team of ['us', 'them']) {
    const directory = path.join(outputDirectory, 'ocr', team);
    const files = fs.readdirSync(directory).filter((file) => file.endsWith('.labels.json')).sort();
    if (files.length !== 42) throw new Error(`${team}: expected 42 screenshots, found ${files.length}`);
    for (let group = 0; group < 6; group++) {
      const stronghold = group + 1;
      const type = stronghold === 1 ? 'Empowered' : stronghold <= 3 ? 'Advanced' : 'Primitive';
      const seen = new Map();
      const totals = [];
      const sheetImages = [];
      for (let capture = 0; capture < 7; capture++) {
        const record = JSON.parse(fs.readFileSync(path.join(directory, files[group * 7 + capture])));
        if (!new RegExp(`Stronghold ${stronghold} `).test(record.stronghold_header)) throw new Error(`Unexpected header: ${record.stronghold_header}`);
        totals.push(Number(record.total_text.replace(/\D/g, '')));
        if (record.labels.length !== 3) throw new Error(`${record.source}: expected 3 powers, found ${record.labels.length}`);
        for (const [position, label] of record.labels.entries()) {
          const slot = (capture === 6 ? 18 : capture * 3 + 1) + position;
          const key = `${team}/${stronghold}/${slot}`;
          const correction = corrections[key] || {};
          const power = correction.power ?? Number(label.power_text.replace(/,/g, ''));
          if (seen.has(slot)) {
            if (seen.get(slot).power !== power) throw new Error(`Conflicting overlapping power: ${key}`);
            continue;
          }
          const source = path.join(root, record.source);
          const hearts = await countIcons(source, { left: 280, top: label.power_y + 45, width: 335, height: 100 }, 'heart');
          const stars = await countIcons(source, { left: 735, top: label.power_y - 135, width: 355, height: 80 }, 'star');
          const parsed = parseLabel(label.text);
          const cropDirectory = `data/extracted/cards/${team}/stronghold_${stronghold}`;
          fs.mkdirSync(path.join(root, cropDirectory), { recursive: true });
          const card = `${cropDirectory}/slot_${String(slot).padStart(2, '0')}.png`;
          const top = label.power_y - (slot === 1 ? 159 : 142);
          const bottom = Math.min(1925, label.power_y + (slot === 1 ? 178 : 162));
          await sharp(source).extract({ left: 50, top, width: 1080, height: bottom - top }).png().toFile(path.join(root, card));
          const strip = await sharp(source).extract({ left: 80, top: label.power_y - 135, width: 1020, height: 80 }).png().toBuffer();
          sheetImages.push({ input: strip, left: ((slot - 1) % 2) * 1020, top: Math.floor((slot - 1) / 2) * 80 });
          const row = {
            team, stronghold, stronghold_type: type, slot,
            player: correction.player ?? corrections.player_names?.[team]?.[group]?.[slot - 1] ?? parsed.player,
            squad: correction.squad ?? parsed.squad,
            power, hearts, stars,
            source_screenshot: record.source, card_image: card,
            review_notes: correction.review_notes ?? (team === 'them' ? 'Decorative glyphs omitted and superscript text flattened where present; see card image.' : parsed.uncertain ? 'Player name OCR; verify exact characters against card image.' : ''),
          };
          seen.set(slot, row);
          rows.push(row);
        }
      }
      const total = [...seen.values()].reduce((sum, row) => sum + row.power, 0);
      const displayedTotal = totals.sort((left, right) => totals.filter((value) => value === right).length - totals.filter((value) => value === left).length)[0];
      const iconIssues = [...seen.values()].filter((row) => row.hearts !== (row.slot === 1 ? 6 : 5) || row.stars !== (row.slot === 1 ? 2 : 1) * (stronghold === 1 ? 3 : stronghold <= 3 ? 2 : 1));
      validation.push({ team, stronghold, squads: seen.size, total_power: total, displayed_total_power: displayedTotal, difference: displayedTotal - total, power_order_issues: powerOrderIssues(seen.values()), icon_issues: iconIssues.map((row) => ({ slot: row.slot, hearts: row.hearts, stars: row.stars })) });
      await sharp({ create: { width: 2040, height: 800, channels: 3, background: '#ffffff' } }).composite(sheetImages).png().toFile(path.join(reviewDirectory, `${team}_${stronghold}.png`));
    }
  }
  const headers = Object.keys(rows[0]);
  fs.writeFileSync(path.join(outputDirectory, 'squads.csv'), '\uFEFF' + [headers.join(','), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(','))].join('\r\n') + '\r\n');
  fs.writeFileSync(path.join(outputDirectory, 'validation.json'), JSON.stringify(validation, null, 2) + '\n');
  console.log(JSON.stringify(validation, null, 2));
  if (validation.some((result) => result.squads !== 20 || result.difference !== 0 || result.power_order_issues.length || result.icon_issues.length)) {
    throw new Error('Squad validation failed; see data/extracted/validation.json.');
  }
  console.log(`Created ${rows.length} CSV rows and card crops.`);
}

module.exports = { powerOrderIssues };
if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });