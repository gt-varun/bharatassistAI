import 'dotenv/config';

import { connectDB, disconnectDB } from '../config/db.js';
import { SchemeModel } from '../models/Scheme.js';
import { mySchemeSupplement } from './mySchemeSupplement.data.js';

const scheme = mySchemeSupplement.find((item) => item.slug === 'bs');

if (!scheme) throw new Error('Banishree scheme record (bs) is missing from the reviewed catalogue.');

const run = async () => {
  await connectDB();
  try {
    const result = await SchemeModel.updateOne({ slug: 'bs' }, { $set: scheme });
    if (result.matchedCount !== 1) {
      throw new Error(`Expected to update one Banishree record, matched ${result.matchedCount}.`);
    }
    console.info('Updated Banishree (bs) using the 24 December 2025 Odisha guideline.');
  } finally {
    await disconnectDB();
  }
};

run().catch((error) => {
  console.error('Banishree catalogue update failed:', error);
  process.exitCode = 1;
});
