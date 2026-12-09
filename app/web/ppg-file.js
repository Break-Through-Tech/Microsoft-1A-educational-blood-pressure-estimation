const decimal = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

function csvFields(line, row) {
  const fields = [];
  const field = /("(?:[^"]|"")*"[ \t]*|[^",]*)(,|$)/gy;
  let next = 0;
  while (true) {
    while (line[next] === " " || line[next] === "\t") next++;
    field.lastIndex = next;
    const match = field.exec(line);
    if (!match) throw new Error(`Check the CSV formatting on row ${row}.`);
    const value = match[1].trim();
    fields.push(value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"').trim() : value);
    if (!match[2]) return fields;
    next = field.lastIndex;
  }
}

export function readPpgWindow(csv, sampleRate) {
  if (!Number.isInteger(sampleRate) || sampleRate < 25 || sampleRate > 1000) {
    throw new Error("Enter a whole-number sample rate between 25 and 1,000 Hz.");
  }
  const count = 30 * sampleRate;
  const lines = csv.replace(/^\uFEFF/, "").trimEnd().split(/\r\n|\n|\r/, count + 1);
  const first = csvFields(lines[0], 1);
  const namedColumn = first.findIndex(field => field.toLowerCase() === "ppg");
  const start = namedColumn < 0 ? 0 : 1;
  if (start === 0 && (first.length !== 1 || !decimal.test(first[0]))) {
    throw new Error("Use a single column of pulse readings or add a column named PPG.");
  }
  if (lines.length - start < count) {
    throw new Error(`A 30-second recording at ${sampleRate} Hz needs at least ${count.toLocaleString()} readings.`);
  }
  const column = Math.max(0, namedColumn);
  return Array.from({ length: count }, (_, i) => {
    const row = start + i + 1;
    const values = csvFields(lines[row - 1], row);
    const value = values[column];
    const number = Number(value);
    if (values.length !== first.length || !decimal.test(value) || !Number.isFinite(Math.fround(number))) {
      throw new Error(`Row ${row} needs a valid PPG reading.`);
    }
    return number;
  });
}
