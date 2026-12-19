ALTER TABLE "StockMovement" DROP CONSTRAINT IF EXISTS "StockMovement_quantity_nonzero";
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_quantity_nonzero" CHECK ("quantity" <> 0);

CREATE OR REPLACE FUNCTION stock_movement_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'StockMovement is append-only: % is not allowed', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS stock_movement_no_update_delete ON "StockMovement";
CREATE TRIGGER stock_movement_no_update_delete
BEFORE UPDATE OR DELETE ON "StockMovement"
FOR EACH ROW EXECUTE FUNCTION stock_movement_immutable();
