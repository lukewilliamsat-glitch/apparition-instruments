alter table public.components add column individually boolean not null default false;
insert into public.components(id,name,category,manufacturer,specs,active) values
 ('RES-VISH-CMF55-1K1-1P','1.1 kΩ','other','Vishay','{"Reference":"CMF551K1000FHEB","Specification":"1.1 kΩ ±1%"}',true),
 ('RES-VISH-CMF55-2K2-1P','2.2 kΩ','other','Vishay','{"Reference":"CMF552K2000FHEB","Specification":"2.2 kΩ ±1%"}',true);
