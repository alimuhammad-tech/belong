-- CreateEnum
CREATE TYPE "ReservationState" AS ENUM ('active', 'allocated', 'released', 'expired');

-- CreateTable
CREATE TABLE "inventory" (
    "variant_id" UUID NOT NULL,
    "on_hand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "allocated" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "inventory_pkey" PRIMARY KEY ("variant_id"),
    CONSTRAINT "inventory_nonnegative" CHECK ("on_hand" >= 0 AND "reserved" >= 0 AND "allocated" >= 0),
    CONSTRAINT "inventory_bounded_allocation" CHECK ("reserved" + "allocated" <= "on_hand")
);

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "delta" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "actor_id" UUID,
    "reference" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preorder_batches" (
    "id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "capacity" INTEGER NOT NULL,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "allocated" INTEGER NOT NULL DEFAULT 0,
    "dispatch_date" TIMESTAMPTZ(6) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "preorder_batches_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "preorder_batches_nonnegative" CHECK ("capacity" >= 0 AND "reserved" >= 0 AND "allocated" >= 0),
    CONSTRAINT "preorder_batches_bounded_capacity" CHECK ("reserved" + "allocated" <= "capacity")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "reference_id" UUID NOT NULL,
    "variant_id" UUID NOT NULL,
    "batch_id" UUID,
    "qty" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "state" "ReservationState" NOT NULL DEFAULT 'active',
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reservations_qty_positive" CHECK ("qty" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "stock_movements_idempotency_key_key" ON "stock_movements"("idempotency_key");
CREATE INDEX "stock_movements_variant_id_created_at_idx" ON "stock_movements"("variant_id", "created_at" DESC);
CREATE INDEX "preorder_batches_variant_id_is_active_dispatch_date_idx" ON "preorder_batches"("variant_id", "is_active", "dispatch_date");
CREATE UNIQUE INDEX "reservations_idempotency_key_key" ON "reservations"("idempotency_key");
CREATE INDEX "reservations_reference_id_idx" ON "reservations"("reference_id");
CREATE INDEX "reservations_state_expires_at_idx" ON "reservations"("state", "expires_at");
CREATE INDEX "reservations_variant_id_idx" ON "reservations"("variant_id");

-- AddForeignKey
ALTER TABLE "inventory" ADD CONSTRAINT "inventory_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "preorder_batches" ADD CONSTRAINT "preorder_batches_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_variant_id_fkey" FOREIGN KEY ("variant_id") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_batch_id_fkey" FOREIGN KEY ("batch_id") REFERENCES "preorder_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Deny direct browser/PostgREST access by default (SECURITY.md & ARCHITECTURE.md)
ALTER TABLE "inventory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "preorder_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reservations" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "inventory", "stock_movements", "preorder_batches", "reservations" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "inventory", "stock_movements", "preorder_batches", "reservations" FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'belong_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "inventory", "preorder_batches", "reservations" TO belong_runtime;
    GRANT SELECT, INSERT ON TABLE "stock_movements" TO belong_runtime;
  END IF;
END
$$;
