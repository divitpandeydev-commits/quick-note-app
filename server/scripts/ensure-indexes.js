#!/usr/bin/env node
/**
 * Index management for the Mongoose models in src/repositories/mongo.js.
 *
 *   npm run db:indexes            dry run: print every index the schemas
 *                                 declare; connects to nothing
 *   npm run db:indexes -- --apply connect (MONGODB_URI) and syncIndexes()
 *                                 every model: creates missing indexes and
 *                                 DROPS indexes no longer in the schemas
 *
 * Production runs with autoIndex off, so run the --apply form in the
 * deploy pipeline before starting a new release, and read the dry-run
 * output first: building a unique index fails if duplicate data exists.
 */
import mongoose from 'mongoose';
import { defineModels, mongoConnectOptions } from '../src/repositories/mongo.js';

const models = defineModels();

function describeIndexes() {
  for (const [name, model] of Object.entries(models)) {
    console.log(`${name} (${model.collection.name}):`);
    for (const [keys, options] of model.schema.indexes()) {
      const flags = [
        options.unique ? 'unique' : null,
        options.expireAfterSeconds !== undefined ? `TTL ${options.expireAfterSeconds}s` : null,
        options.name ? `name=${options.name}` : null,
      ].filter(Boolean).join(', ');
      console.log(`  ${JSON.stringify(keys)}${flags ? `  [${flags}]` : ''}`);
    }
  }
}

async function main() {
  if (!process.argv.includes('--apply')) {
    console.log('[db:indexes] dry run — indexes declared by the schemas:');
    describeIndexes();
    console.log('[db:indexes] re-run with --apply (and MONGODB_URI set) to sync them.');
    return;
  }
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('[db:indexes] MONGODB_URI is not set — nothing to sync.');
    process.exitCode = 1;
    return;
  }
  await mongoose.connect(uri, mongoConnectOptions());
  try {
    for (const [name, model] of Object.entries(models)) {
      const dropped = await model.syncIndexes();
      console.log(`[db:indexes] ${name}: synced${dropped.length ? `, dropped ${dropped.join(', ')}` : ''}`);
    }
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => { console.error(`[db:indexes] failed: ${err.message}`); process.exit(1); });
