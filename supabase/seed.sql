-- Starter catalog for local development. Prices match the current site.
insert into public.service_categories (name, sort_order) values
  ('TOEFL', 1), ('TOEIC', 2), ('UKBI', 3), ('PASCASARJANA', 4), ('UJIAN KOMPETENSI', 5),
  ('PSIKOTEST', 6), ('KEMENKEU', 7), ('SIMAK UI', 8), ('PLTI', 9), ('ENGLISH', 10),
  ('TPA', 11), ('TKDA', 12), ('SKOLASTIK', 13)
on conflict (name) do nothing;

with s as (
  insert into public.services (category_id, name, terms, sort_order)
  select id, 'TOEFL ITP ETS',
         array['Remote tidak boleh memakai lembaga Cikini, Texas, Colorado dan YEC.'], 1
  from public.service_categories where name = 'TOEFL'
  returning id
)
insert into public.service_packages (service_id, label, price, min_down_payment, sort_order)
select s.id, v.label, v.price, v.dp, v.sort
from s, (values ('500–549', 500000, 250000, 1), ('550–599', 550000, 275000, 2), ('600++', 650000, 325000, 3))
  as v(label, price, dp, sort);
