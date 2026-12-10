-- ============================================================
-- KASATGAS — seed data (mirrors packages/shared/src/data/*)
-- Idempotent: safe to re-run.
-- ============================================================

insert into public.weapons
  (id, name, category, rarity, damage, pellets, rpm, accuracy, range_meters, reload_ms, magazine, reserve_ammo, description, unlocked_by_default, unlock_cost, unlock_level)
values
  ('vortex-ar01','Vortex AR-01','assault_rifle','common',24,1,540,0.72,45,2100,30,90,'Rifle serbu serbaguna dengan recoil stabil.',true,null,null),
  ('ranger-ar77','Ranger AR-77','assault_rifle','rare',30,1,460,0.78,55,2300,24,72,'AR berdamage tinggi dengan laju tembak lebih pelan.',false,1200,5),
  ('phantom-smg07','Phantom SMG-07','submachine_gun','uncommon',15,1,880,0.60,22,1600,36,144,'SMG laju-tembak ekstrem untuk jarak dekat.',true,null,null),
  ('titan-shotgun','Titan Shotgun','shotgun','uncommon',11,8,70,0.55,12,2900,6,24,'Sebaran 8 pellet mematikan dalam radius dekat.',true,null,null),
  ('shadow-sniper','Shadow Sniper','sniper_rifle','epic',92,1,42,0.94,80,3400,5,20,'Eliminasi presisi jarak jauh.',false,2500,10),
  ('nova-pistol','Nova Pistol','pistol','common',22,1,330,0.68,25,1200,12,48,'Sidearm ringan dan cepat.',true,null,null),
  ('viper-p9','Viper P9','pistol','rare',28,1,300,0.74,30,1300,10,40,'Pistol kaliber besar, akurasi tinggi.',false,800,3),
  ('pulse-blade','Pulse Blade','melee','rare',55,1,80,1.00,2.5,0,0,0,'Pedang energi untuk finisher jarak sangat dekat.',true,null,null)
on conflict (id) do update set
  damage = excluded.damage, rpm = excluded.rpm, accuracy = excluded.accuracy,
  range_meters = excluded.range_meters, magazine = excluded.magazine;

insert into public.game_items (id, name, category, rarity, description, effect, stackable)
values
  ('medkit-s','Field Medkit','medkit','common','Memulihkan 35 HP.','{"healHp":35}',true),
  ('medkit-l','Trauma Kit','medkit','rare','Memulihkan 75 HP.','{"healHp":75}',true),
  ('armor-plate','Armor Plate','armor','uncommon','Menambah 50 armor (maks 100).','{"addArmor":50}',true),
  ('ammo-box','Ammo Cache','ammo','common','Isi ulang 60 peluru cadangan.','{"ammoAmount":60}',true),
  ('scan-pulse','Scan Pulse','utility','epic','Menampilkan arah musuh terdekat di radar 8 detik.',null,true)
on conflict (id) do update set effect = excluded.effect;
