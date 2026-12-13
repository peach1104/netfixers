// Prints the hash to paste into a mission's "codeHash" in data/missions.json.
// Usage:  node tools/hash-code.mjs "YOUR-CODE"
import { normalizeCode, sha256Hex } from '../js/validation.js';

const input = process.argv.slice(2).join(' ');
if (!input) {
  console.error('Usage: node tools/hash-code.mjs "YOUR-CODE"');
  process.exit(1);
}
const code = normalizeCode(input);
console.log(`Code (normalised): ${code}`);
console.log(`codeHash:          ${await sha256Hex(code)}`);
