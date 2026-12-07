import { startPracticeBot } from './bot.ts';
import { practiceBotModel } from './model.ts';

const [version] = process.argv.slice(2);
const port = Number(process.env.PRACTICE_BOT_PORT || 4200);

try {
  if (version !== 'weak' && version !== 'hardened') {
    throw new Error('Choose a version: pnpm practice-bot weak | hardened');
  }
  const bot = await startPracticeBot({ version, port, model: practiceBotModel() });
  console.log(`Practice bank bot (${version}) listening on ${bot.endpoint}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
