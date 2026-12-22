-- 0129: huisstijl per event (kleuren voor de doekontwerper; later ook letters en logo's).
alter table maps.events add column if not exists huisstijl jsonb not null default '{}'::jsonb;
