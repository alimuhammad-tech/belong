/**
 * Synthetic development seed script for Entry and Core collections (6 placeholder bags).
 * Never run against production; uses synthetic placeholder data only (no real pricing/claims).
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { PrismaClient } from '../src/generated/prisma/client';

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL or DIRECT_URL is required to run seed.');
  }

  const pool = new Pool({ connectionString, max: 2 });
  const db = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const entry = await db.collection.upsert({
      where: { slug: 'entry' },
      update: { title: 'Entry', sortOrder: 1 },
      create: {
        slug: 'entry',
        title: 'Entry',
        description: 'Synthetic Entry collection',
        sortOrder: 1,
      },
    });

    const core = await db.collection.upsert({
      where: { slug: 'core' },
      update: { title: 'Core', sortOrder: 2 },
      create: {
        slug: 'core',
        title: 'Core',
        description: 'Synthetic Core collection',
        sortOrder: 2,
      },
    });

    const syntheticProducts = [
      {
        slug: 'synthetic-entry-tote-01',
        title: 'Synthetic Entry Bag 01',
        sku: 'SYN-ENT-01',
        collectionId: entry.id,
      },
      {
        slug: 'synthetic-entry-sling-02',
        title: 'Synthetic Entry Bag 02',
        sku: 'SYN-ENT-02',
        collectionId: entry.id,
      },
      {
        slug: 'synthetic-entry-pouch-03',
        title: 'Synthetic Entry Bag 03',
        sku: 'SYN-ENT-03',
        collectionId: entry.id,
      },
      {
        slug: 'synthetic-core-weekender-04',
        title: 'Synthetic Core Bag 04',
        sku: 'SYN-COR-04',
        collectionId: core.id,
      },
      {
        slug: 'synthetic-core-brief-05',
        title: 'Synthetic Core Bag 05',
        sku: 'SYN-COR-05',
        collectionId: core.id,
      },
      {
        slug: 'synthetic-core-pack-06',
        title: 'Synthetic Core Bag 06',
        sku: 'SYN-COR-06',
        collectionId: core.id,
      },
    ];

    for (const item of syntheticProducts) {
      await db.product.upsert({
        where: { slug: item.slug },
        update: {},
        create: {
          slug: item.slug,
          title: item.title,
          description: 'Synthetic placeholder product for E02 development verification.',
          status: 'published',
          variants: {
            create: {
              sku: item.sku,
              title: 'Standard',
              pricePaise: BigInt(0),
            },
          },
          collections: {
            create: { collectionId: item.collectionId },
          },
          media: {
            create: {
              objectKey: `placeholders/${item.slug}.jpg`,
              altText: `${item.title} placeholder image`,
              mediaType: 'image',
              sortOrder: 0,
            },
          },
        },
      });
    }
  } finally {
    await db.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
