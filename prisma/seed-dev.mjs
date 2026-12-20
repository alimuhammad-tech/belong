import pg from 'pg';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to run dev seed in production.');
}

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL or DIRECT_URL must be set.');
}

const SEED_SHIPPING_ZONES = [
  {
    code: 'METRO',
    name: 'Metro India',
    pinPrefixes: [
      '110',
      '122',
      '201',
      '302',
      '380',
      '400',
      '401',
      '411',
      '500',
      '560',
      '600',
      '700',
    ],
    isServiceable: true,
    feePaise: 4900,
  },
  {
    code: 'PAN-INDIA',
    name: 'Pan-India (Rest of India)',
    pinPrefixes: ['1', '2', '3', '4', '5', '6', '7', '8'],
    isServiceable: true,
    feePaise: 9900,
  },
];

const SEED_COLLECTIONS = [
  {
    slug: 'entry',
    title: 'Entry',
    description: 'Accessible everyday essentials built for daily movement.',
    sortOrder: 1,
  },
  {
    slug: 'core',
    title: 'Core',
    description: 'Refined silhouettes with stronger design, structure, and utility.',
    sortOrder: 2,
  },
];

const SEED_PRODUCTS = [
  {
    slug: 'the-everyday-backpack',
    title: 'The Everyday Backpack',
    description:
      'A versatile everyday silhouette with a spacious interior, organized compartments, and ergonomic back support. (Synthetic dev preview item)',
    collectionSlug: 'entry',
    specifications: {
      Material: 'Water-resistant matte canvas',
      Capacity: '18L',
      'Laptop Fit': 'Up to 15.6 inch',
      Weight: '680g',
    },
    variants: [
      {
        sku: 'BLG-EVD-BLK',
        title: 'Obsidian Black',
        pricePaise: 199900,
        mrpPaise: 249900,
        onHand: 25,
      },
      {
        sku: 'BLG-EVD-OLI',
        title: 'Olive Slate',
        pricePaise: 199900,
        mrpPaise: 249900,
        onHand: 18,
      },
      { sku: 'BLG-EVD-TAN', title: 'Warm Tan', pricePaise: 199900, mrpPaise: 249900, onHand: 12 },
    ],
    media: [
      {
        objectKey: '/images/bags/synthetic-entry-tote-01.jpg',
        altText: 'The Everyday Backpack — Front Studio View',
        sortOrder: 0,
      },
      {
        objectKey: '/images/bags/synthetic-entry-sling-02.jpg',
        altText: 'The Everyday Backpack — Three-Quarter View',
        sortOrder: 1,
      },
      {
        objectKey: '/images/bags/synthetic-entry-pouch-03.jpg',
        altText: 'The Everyday Backpack — Organized Interior',
        sortOrder: 2,
      },
    ],
  },
  {
    slug: 'the-nomad-backpack',
    title: 'The Nomad Backpack',
    description:
      'Designed for more — with structured panels, expanded storage, and all-day carry support. (Synthetic dev preview item)',
    collectionSlug: 'core',
    specifications: {
      Material: 'Recycled ballistic nylon & vegan trim',
      Capacity: '22L',
      'Laptop Fit': 'Up to 16 inch',
      Weight: '820g',
    },
    variants: [
      {
        sku: 'BLG-NMD-MOS',
        title: 'Moss & Saddle',
        pricePaise: 289900,
        mrpPaise: 349900,
        onHand: 20,
      },
      {
        sku: 'BLG-NMD-BLK',
        title: 'Matte Black',
        pricePaise: 289900,
        mrpPaise: 349900,
        onHand: 15,
      },
    ],
    media: [
      {
        objectKey: '/images/bags/synthetic-core-weekender-04.jpg',
        altText: 'The Nomad Backpack — Front Studio View',
        sortOrder: 0,
      },
      {
        objectKey: '/images/editorial/craftsmanship-detail.jpg',
        altText: 'The Nomad Backpack — Hardware & Pocket Detail',
        sortOrder: 1,
      },
    ],
  },
  {
    slug: 'the-trail-backpack',
    title: 'The Trail Backpack',
    description:
      'A refined utility pack built for work, weekend travel, and beyond. (Synthetic dev preview item)',
    collectionSlug: 'core',
    specifications: {
      Material: 'Structured pebble-grain faux leather',
      Capacity: '24L',
      'Laptop Fit': 'Up to 16 inch',
      Weight: '940g',
    },
    variants: [
      { sku: 'BLG-TRL-BLK', title: 'Jet Black', pricePaise: 329900, mrpPaise: 399900, onHand: 14 },
      { sku: 'BLG-TRL-ESP', title: 'Espresso', pricePaise: 329900, mrpPaise: 399900, onHand: 10 },
    ],
    media: [
      {
        objectKey: '/images/editorial/lifestyle-feature.jpg',
        altText: 'The Trail Backpack — Full-Width Lifestyle View',
        sortOrder: 0,
      },
      {
        objectKey: '/images/bags/synthetic-core-brief-05.jpg',
        altText: 'The Trail Backpack — Studio Front View',
        sortOrder: 1,
      },
    ],
  },
];

const pool = new pg.Pool({ connectionString });

async function main() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const zone of SEED_SHIPPING_ZONES) {
      const zoneRes = await client.query(
        `INSERT INTO shipping_zones (id, code, name, pin_prefixes, is_serviceable, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3::text[], $4, now())
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               pin_prefixes = EXCLUDED.pin_prefixes,
               is_serviceable = EXCLUDED.is_serviceable,
               updated_at = now()
         RETURNING id`,
        [zone.code, zone.name, zone.pinPrefixes, zone.isServiceable],
      );
      const zoneId = zoneRes.rows[0].id;
      const existingRates = await client.query(
        `SELECT count(*)::int AS cnt FROM shipping_rates WHERE zone_id = $1 AND is_active = true`,
        [zoneId],
      );
      if (existingRates.rows[0].cnt === 0) {
        await client.query(
          `INSERT INTO shipping_rates (id, zone_id, fee_paise, is_active, effective_from)
           VALUES (gen_random_uuid(), $1, $2, true, now())`,
          [zoneId, zone.feePaise],
        );
      }
    }

    const collectionIds = new Map();

    for (const col of SEED_COLLECTIONS) {
      const res = await client.query(
        `INSERT INTO collections (id, slug, title, description, sort_order, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, now())
         ON CONFLICT (slug) DO UPDATE
           SET title = EXCLUDED.title,
               description = EXCLUDED.description,
               sort_order = EXCLUDED.sort_order,
               updated_at = now()
         RETURNING id`,
        [col.slug, col.title, col.description, col.sortOrder],
      );
      collectionIds.set(col.slug, res.rows[0].id);
    }

    for (const prod of SEED_PRODUCTS) {
      const prodRes = await client.query(
        `INSERT INTO products (id, slug, title, description, status, specifications, updated_at)
         VALUES (gen_random_uuid(), $1, $2, $3, 'published', $4::jsonb, now())
         ON CONFLICT (slug) DO UPDATE
           SET title = EXCLUDED.title,
               description = EXCLUDED.description,
               status = 'published',
               specifications = EXCLUDED.specifications,
               updated_at = now()
         RETURNING id`,
        [prod.slug, prod.title, prod.description, JSON.stringify(prod.specifications)],
      );
      const productId = prodRes.rows[0].id;
      const collectionId = collectionIds.get(prod.collectionSlug);

      await client.query(
        `INSERT INTO product_collections (product_id, collection_id)
         VALUES ($1, $2)
         ON CONFLICT (product_id, collection_id) DO NOTHING`,
        [productId, collectionId],
      );

      for (const v of prod.variants) {
        const varRes = await client.query(
          `INSERT INTO variants (id, product_id, sku, title, price_paise, mrp_paise, updated_at)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, now())
           ON CONFLICT (sku) DO UPDATE
             SET title = EXCLUDED.title,
                 price_paise = EXCLUDED.price_paise,
                 mrp_paise = EXCLUDED.mrp_paise,
                 updated_at = now()
           RETURNING id`,
          [productId, v.sku, v.title, v.pricePaise, v.mrpPaise],
        );
        const variantId = varRes.rows[0].id;

        await client.query(
          `INSERT INTO inventory (variant_id, on_hand, reserved, updated_at)
           VALUES ($1, $2, 0, now())
           ON CONFLICT (variant_id) DO UPDATE
             SET on_hand = EXCLUDED.on_hand,
                 updated_at = now()`,
          [variantId, v.onHand],
        );
      }

      const mediaCount = await client.query(
        `SELECT count(*)::int AS cnt FROM media WHERE product_id = $1`,
        [productId],
      );
      if (mediaCount.rows[0].cnt === 0) {
        for (const m of prod.media) {
          await client.query(
            `INSERT INTO media (id, product_id, object_key, alt_text, media_type, sort_order)
             VALUES (gen_random_uuid(), $1, $2, $3, 'image', $4)`,
            [productId, m.objectKey, m.altText, m.sortOrder],
          );
        }
      }
    }

    await client.query('COMMIT');
    console.info(
      `Seeded ${SEED_COLLECTIONS.length} collections and ${SEED_PRODUCTS.length} published products.`,
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
