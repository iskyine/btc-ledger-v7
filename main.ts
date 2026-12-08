import { createInterface } from 'node:readline';
import { Rotation } from './rotation.ts';

const bot = new Rotation();
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  const action = bot.decide(JSON.parse(line));
  process.stdout.write(JSON.stringify(action) + '\n');
}
