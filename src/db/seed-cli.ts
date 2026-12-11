import 'dotenv/config';
import { runSeedCli } from './seed.ts';

const force = process.argv.includes('--force');

runSeedCli(force)
  .then(() => {
    console.log(
      force
        ? 'Rana Aachar database cleanly synced and updated (force mode).'
        : 'Rana Aachar database seeded & synced successfully.'
    );
    process.exit(0);
  })
  .catch((err) => {
    console.error('Database seed failed:', err);
    process.exit(1);
  });
