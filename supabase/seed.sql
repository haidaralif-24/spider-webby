-- Starter content. Existing records with the same slug or seed key keep
-- their edits. Run against a migrated database.

with starter(slug, field_slug, title, hook, est_minutes, materials, steps, concept_title, concept_body) as (
  values
    ('jembatan-kertas-lipat', 'fisika', 'Jembatan Kertas',
     'Mana yang lebih kuat? Kertas rata atau kertas yang dilipat?', 10,
     array['2 lembar kertas yang sama', '2 buku dengan tebal yang sama', '10 koin yang sama'],
     '[
       ["Susun dua buku", "Beri jarak selebar telapak tangan di antara buku."],
       ["Coba kertas rata", "Letakkan satu kertas di atas kedua buku. Taruh koin satu per satu di tengah. Hitung koin yang bisa ditahan."],
       ["Lipat kertas kedua", "Lipat maju dan mundur seperti kipas. Buka sedikit lipatannya."],
       ["Coba kertas lipat", "Letakkan kertas lipat di atas kedua buku. Taruh koin di tengah. Bandingkan jumlahnya."]
     ]'::jsonb,
     'Bentuk bisa menambah kekuatan',
     'Kertas rata mudah melengkung. Lipatan membuat kertas lebih sulit melengkung. Karena itu, kertas lipat biasanya bisa menahan lebih banyak koin.'),
    ('gula-dan-beras', 'kimia', 'Gula dan Beras dalam Air',
     'Gula dan beras sama-sama putih. Apa yang terjadi saat keduanya masuk ke air?', 10,
     array['2 gelas bening dari plastik', 'Air biasa', '1 sendok kecil', '1 sendok kecil gula', '1 sendok kecil beras'],
     '[
       ["Isi dua gelas", "Isi kedua gelas dengan air sampai setengah."],
       ["Masukkan gula", "Masukkan gula ke gelas pertama. Aduk sampai butir gula tidak terlihat."],
       ["Masukkan beras", "Bilas sendok. Masukkan beras ke gelas kedua. Aduk dengan cara yang sama."],
       ["Lihat dasar gelas", "Lihat kedua gelas setelah air tenang. Di gelas mana kamu masih bisa melihat butirannya?"]
     ]'::jsonb,
     'Apa artinya larut?',
     'Gula larut. Artinya, gula menyebar di dalam air. Gulanya masih ada, meski butirnya tidak terlihat. Beras tetap berbentuk butir dan turun ke dasar gelas.'),
    ('kacang-mulai-tumbuh', 'biologi', 'Kacang Hijau Mulai Tumbuh',
     'Apakah biji bisa mulai tumbuh tanpa air? Coba bandingkan dua kelompok biji.', 10,
     array['6 biji kacang hijau kering', '2 wadah dangkal dari plastik', '2 lembar tisu', 'Air biasa'],
     '[
       ["Siapkan dua wadah", "Alasi setiap wadah dengan selembar tisu. Basahi tisu di satu wadah saja."],
       ["Letakkan biji", "Letakkan tiga biji di setiap wadah. Taruh kedua wadah berdampingan."],
       ["Lihat tiap hari", "Lihat bijinya selama empat hari. Tambah sedikit air jika tisu basah mulai kering. Biarkan tisu satunya tetap kering."],
       ["Bandingkan kedua wadah", "Cari akar kecil yang keluar dari biji. Di wadah mana akar terlihat?"]
     ]'::jsonb,
     'Biji butuh air',
     'Biji menyerap air dari tisu basah. Akar kecil biasanya keluar lebih dulu. Ini tanda biji mulai tumbuh.')
), experiments as (
  insert into public.experiments
    (slug, field_slug, title, hook, difficulty, est_minutes, status, published_at, translations)
  select slug, field_slug, title, hook, 'mudah', est_minutes, 'published', now(),
    jsonb_build_object('id', jsonb_build_object('title', title, 'hook', hook))
  from starter on conflict (slug) do nothing
  returning id, slug
), materials as (
  insert into public.experiment_materials (experiment_id, order_index, label)
  select e.id, item.position - 1, item.label
  from experiments e join starter s using (slug)
  cross join lateral unnest(s.materials) with ordinality as item(label, position)
), steps as (
  insert into public.experiment_steps (experiment_id, order_index, title, flow_label, body)
  select e.id, item.position - 1, item.step->>0, item.step->>0, item.step->>1
  from experiments e join starter s using (slug)
  cross join lateral jsonb_array_elements(s.steps) with ordinality as item(step, position)
), concepts as (
  insert into public.experiment_concepts (experiment_id, order_index, title, body)
  select e.id, 0, s.concept_title, s.concept_body
  from experiments e join starter s using (slug)
), safety(slug, hazard, prevention, response) as (
  values
    ('jembatan-kertas-lipat', 'Koin kecil bisa tertelan.',
     'Jauhkan koin dari mulut dan dari adik kecil.', 'Jika koin tertelan, segera panggil orang dewasa.'),
    ('gula-dan-beras', 'Air yang tumpah bisa membuat lantai licin.',
     'Letakkan gelas di tengah meja.', 'Jika air tumpah, lap sampai kering.'),
    ('kacang-mulai-tumbuh', 'Jamur bisa tumbuh pada tisu yang basah.',
     'Jangan makan biji dari percobaan. Cuci tangan setelah selesai.',
     'Jika ada jamur, minta orang dewasa membuang biji dan tisu.')
)
insert into public.experiment_hazards (experiment_id, order_index, hazard, prevention, response, translations)
select e.id, 0, s.hazard, s.prevention, s.response,
  jsonb_build_object('id', jsonb_build_object('hazard', s.hazard, 'prevention', s.prevention, 'response', s.response))
from experiments e join safety s using (slug);

with starter(seed_key, field_slug, level, prompt, explanation, labels, correct_position) as (
  values
    ('starter-fisika-bayangan', 'fisika', 1, 'Kapan bayanganmu muncul?',
     'Bayangan muncul saat tubuhmu menghalangi cahaya.',
     array['Saat tubuhku menghalangi cahaya', 'Saat ruangan gelap gulita', 'Saat aku menutup mata'], 1),
    ('starter-kimia-gula', 'kimia', 1, 'Apa yang terjadi saat sedikit gula diaduk dalam air?',
     'Gula larut. Artinya, gula menyebar di dalam air. Airnya jadi manis.',
     array['Gula berubah jadi pasir', 'Gula larut dalam air', 'Gula berubah jadi es'], 2),
    ('starter-biologi-akar', 'biologi', 1, 'Bagian mana yang biasanya menyerap air dari tanah?',
     'Akar menyerap air dari tanah. Air itu membantu tumbuhan tumbuh.',
     array['Bunga', 'Buah', 'Akar'], 3),
    ('starter-fisika-magnet', 'fisika', 2, 'Benda mana yang bisa ditarik magnet?',
     'Magnet bisa menarik besi. Kayu dan kertas tidak ikut tertarik.',
     array['Potongan kayu', 'Paku besi', 'Selembar kertas'], 2),
    ('starter-fisika-jatuh', 'fisika', 1, 'Ke mana bola bergerak saat kamu melepasnya?',
     'Bola jatuh ke bawah. Gravitasi adalah tarikan Bumi pada benda.',
     array['Ke samping', 'Ke atas', 'Ke bawah'], 3),
    ('starter-fisika-bunyi', 'fisika', 3, 'Apa yang dilakukan penggaris lentur saat dipetik di tepi meja?',
     'Penggaris bergetar. Artinya, penggaris bergerak bolak-balik dengan cepat. Gerak itu membuat bunyi.',
     array['Bergetar', 'Mencair', 'Memanjang'], 1),
    ('starter-kimia-es', 'kimia', 1, 'Apa yang terjadi pada es batu di meja?',
     'Es mencair saat menerima panas dari sekitarnya. Es berubah menjadi air.',
     array['Es berubah jadi air', 'Es berubah jadi gula', 'Es tetap sama'], 1),
    ('starter-kimia-minyak', 'kimia', 2, 'Di mana minyak berada setelah dituang ke air dan didiamkan?',
     'Minyak mengapung di atas air. Minyak dan air membentuk dua lapisan.',
     array['Di dasar gelas', 'Di atas air', 'Menyebar rata di air'], 2),
    ('starter-kimia-garam', 'kimia', 3, 'Air garam dibiarkan sampai kering. Apa yang tertinggal?',
     'Air menguap. Artinya, air berubah menjadi gas dan bercampur dengan udara. Garam tertinggal.',
     array['Gula', 'Minyak', 'Garam'], 3),
    ('starter-biologi-bernapas', 'biologi', 1, 'Bagian tubuh mana yang membantu kita bernapas?',
     'Paru-paru menerima udara saat kita menarik napas.',
     array['Lutut', 'Paru-paru', 'Gigi'], 2),
    ('starter-biologi-cahaya', 'biologi', 3, 'Apa yang membantu daun hijau membuat makanan untuk tumbuhan?',
     'Daun hijau memakai cahaya untuk membuat makanan bagi tumbuhan.',
     array['Bunyi', 'Pasir', 'Cahaya'], 3),
    ('starter-biologi-kupu-kupu', 'biologi', 2, 'Hewan apa yang berubah menjadi kupu-kupu?',
     'Ulat berubah menjadi kepompong. Kupu-kupu lalu keluar dari kepompong.',
     array['Ulat', 'Semut', 'Cacing tanah'], 1)
), questions as (
  insert into public.trivia_questions (import_key, field_slug, prompt, explanation, level, status, published_at, translations)
  select encode(sha256(convert_to(seed_key, 'UTF8')), 'hex'), field_slug, prompt, explanation, level, 'published', now(),
    jsonb_build_object('id', jsonb_build_object('prompt', prompt, 'explanation', explanation))
  from starter on conflict (import_key) do nothing
  returning id, import_key
)
insert into public.trivia_options (question_id, order_index, label, is_correct, translations)
select q.id, answer.position - 1, answer.label, answer.position = s.correct_position,
  jsonb_build_object('id', jsonb_build_object('label', answer.label))
from questions q
join starter s on q.import_key = encode(sha256(convert_to(s.seed_key, 'UTF8')), 'hex')
cross join lateral unnest(s.labels) with ordinality as answer(label, position);
