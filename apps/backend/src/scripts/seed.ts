// Side-effect import so this actually runs before the imports below load —
// see the comment in src/server.ts for why `import dotenv from 'dotenv';
// dotenv.config();` placed ahead of other imports doesn't guarantee that.
import 'dotenv/config';

import bcrypt from 'bcryptjs';
import { connectDB, disconnectDB } from '../config/db.js';
import { SchemeModel } from '../models/Scheme.js';
import { UserModel } from '../models/User.js';
import { CitizenProfileModel } from '../models/CitizenProfile.js';
import { logger } from '../utils/logger.js';
import { realSchemes } from './schemes.data.js';


export const seedDatabase = async () => {
  try {
    await connectDB();
    logger.info({ count: realSchemes.length }, 'Upserting government scheme records');
    const operations = realSchemes.map((scheme) => ({
      updateOne: {
        filter: { slug: scheme.slug },
        update: {
          $set: {
            ...scheme,
            dataReviewStatus: scheme.dataReviewStatus ?? 'needs_review'
          }
        },
        upsert: true
      }
    }));
    const result = await SchemeModel.bulkWrite(operations);
    logger.info(
      { inserted: result.upsertedCount, updated: result.modifiedCount },
      'Scheme catalogue synchronized without deleting existing records'
    );

    // Demo credentials belong only in a developer database. Never create a
    // predictable account as a side effect of production catalogue seeding.
    if (process.env.NODE_ENV !== 'production') {
      logger.info('Ensuring the local demo user and profile exist');
      const passwordHash = await bcrypt.hash('password123', 10);
      const testUser = await UserModel.findOneAndUpdate(
        { email: 'citizen@example.com' },
        {
          $setOnInsert: {
            phone: '9876543210',
            email: 'citizen@example.com',
            passwordHash,
            preferredLanguage: 'en',
            refreshTokenVersion: 0
          }
        },
        { upsert: true, new: true }
      );
      if (!testUser) throw new Error('Could not ensure local demo user');

      await CitizenProfileModel.updateOne(
        { userId: testUser._id },
        {
          $setOnInsert: {
            userId: testUser._id,
            state: 'Karnataka',
            district: 'Bengaluru Urban',
            age: 20,
            gender: 'male',
            occupationCategory: 'student',
            incomeBand: '<2.5L',
            educationLevel: 'undergraduate',
            category: 'General',
            disabilityStatus: false
          }
        },
        { upsert: true }
      );
    }

    logger.info('Database seeding completed successfully');
  } catch (error) {
    logger.error({ error }, 'Database seeding failed');
    process.exit(1);
  } finally {
    await disconnectDB();
  }
};

seedDatabase();
