-- Additive presentation-only setting. Existing manufacturer keys, labels and RLS are unchanged.
alter table public.catalogue_options add column if not exists short_label text;
alter table public.catalogue_options add constraint catalogue_options_short_label_check
 check (short_label is null or (option_set='manufacturer' and short_label=btrim(short_label) and char_length(short_label) between 1 and 40));
update public.catalogue_options set short_label='CDE' where option_set='manufacturer' and option_key='cde' and label='Cornell Dubilier / Knowles (CDE)' and short_label is null;
update public.catalogue_options set short_label='Apparition' where option_set='manufacturer' and option_key='apparition' and label='Apparition Instruments' and short_label is null;
update public.catalogue_options set short_label='Vishay Dale' where option_set='manufacturer' and option_key='vishay_dale' and label='Vishay / Dale' and short_label is null;
