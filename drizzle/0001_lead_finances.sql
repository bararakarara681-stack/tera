-- Keep one immutable source for each parsed amount, with separate projections
-- for internal calculations and the client-facing price.
ALTER TABLE leads
  ADD CONSTRAINT payload_is_object CHECK (jsonb_typeof(payload) = 'object'),
  ADD COLUMN production_cost_min integer GENERATED ALWAYS AS ((payload->>'productionCostMin')::integer) STORED,
  ADD COLUMN production_cost_max integer GENERATED ALWAYS AS ((payload->>'productionCostMax')::integer) STORED,
  ADD COLUMN production_cost_raw text GENERATED ALWAYS AS (payload->>'productionCostRaw') STORED,
  ADD COLUMN production_confidence text GENERATED ALWAYS AS (payload->>'productionConfidence') STORED,
  ADD COLUMN cost_breakdown_raw text GENERATED ALWAYS AS (payload->>'costBreakdownRaw') STORED,
  ADD COLUMN estimated_price_min integer GENERATED ALWAYS AS ((payload->>'estimatedPriceMin')::integer) STORED,
  ADD COLUMN estimated_price_max integer GENERATED ALWAYS AS ((payload->>'estimatedPriceMax')::integer) STORED,
  ADD COLUMN estimated_price_raw text GENERATED ALWAYS AS (payload->>'estimatedPriceRaw') STORED,
  ADD COLUMN price_spread_ratio numeric GENERATED ALWAYS AS ((payload->>'priceSpreadRatio')::numeric) STORED;
