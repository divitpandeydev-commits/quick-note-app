import { createMemoryRepository } from './memory.js';

export async function createRepository(config) {
  if (config.mongodbUri) {
    const { createMongoRepository } = await import('./mongo.js');
    return createMongoRepository(config.mongodbUri);
  }
  return createMemoryRepository();
}
