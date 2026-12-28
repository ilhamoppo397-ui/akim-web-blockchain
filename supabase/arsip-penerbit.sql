-- Mengunci logo dan tanda tangan sertifikat lama.
-- Tempel seluruh isi file ini di Supabase > SQL Editor, lalu klik Run. Aman dijalankan ulang.
begin;

-- Setiap perubahan data pelanggan disimpan sebagai versi baru.
-- PDF memakai versi yang berlaku saat sertifikat diterbitkan.
create table if not exists public.penerbit_arsip (
  id bigint generated always as identity primary key,
  nama text not null,
  penanda_tangan text not null default '',
  jabatan text not null default '',
  logo text not null default '',
  tanda_tangan text not null default '',
  berlaku_sejak timestamptz not null default now()
);
create index if not exists penerbit_arsip_nama_waktu on public.penerbit_arsip (nama, berlaku_sejak);

-- Data yang ada sekarang menjadi versi pertama, berlaku untuk semua sertifikat lama
insert into public.penerbit_arsip (nama, penanda_tangan, jabatan, logo, tanda_tangan, berlaku_sejak)
select p.nama, coalesce(p.penanda_tangan, ''), coalesce(p.jabatan, ''), coalesce(p.logo, ''), coalesce(p.tanda_tangan, ''), 'epoch'
from public.penerbit p
where not exists (select 1 from public.penerbit_arsip a where a.nama = p.nama);

-- Hanya server (kunci rahasia) yang boleh membaca dan menulis
alter table public.penerbit enable row level security;
alter table public.penerbit_arsip enable row level security;
revoke all on public.penerbit_arsip from anon, authenticated;
grant select, insert, update on public.penerbit_arsip to service_role;

-- Simpan data pelanggan dan arsipnya sekaligus: berhasil dua-duanya atau batal dua-duanya.
-- p_perbaikan = true: betulkan versi terakhir, jadi sertifikat yang memakainya ikut berubah.
create or replace function public.simpan_penerbit(
  p_nama text, p_penanda_tangan text, p_jabatan text, p_logo text, p_tanda_tangan text,
  p_perbaikan boolean default false
) returns void
language plpgsql
set search_path = ''
as $$
declare
  terakhir public.penerbit_arsip;
begin
  insert into public.penerbit (nama, penanda_tangan, jabatan, logo, tanda_tangan, updated_at)
  values (p_nama, p_penanda_tangan, p_jabatan, p_logo, p_tanda_tangan, now())
  on conflict (nama) do update set
    penanda_tangan = excluded.penanda_tangan, jabatan = excluded.jabatan,
    logo = excluded.logo, tanda_tangan = excluded.tanda_tangan, updated_at = excluded.updated_at;

  select * into terakhir from public.penerbit_arsip
  where nama = p_nama order by berlaku_sejak desc, id desc limit 1;

  if terakhir.id is not null
    and (terakhir.penanda_tangan, terakhir.jabatan, terakhir.logo, terakhir.tanda_tangan)
      = (p_penanda_tangan, p_jabatan, p_logo, p_tanda_tangan) then
    return; -- tidak ada yang berubah
  end if;

  if p_perbaikan and terakhir.id is not null then
    update public.penerbit_arsip set
      penanda_tangan = p_penanda_tangan, jabatan = p_jabatan, logo = p_logo, tanda_tangan = p_tanda_tangan
    where id = terakhir.id;
  else
    insert into public.penerbit_arsip (nama, penanda_tangan, jabatan, logo, tanda_tangan)
    values (p_nama, p_penanda_tangan, p_jabatan, p_logo, p_tanda_tangan);
  end if;
end;
$$;
revoke execute on function public.simpan_penerbit(text, text, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.simpan_penerbit(text, text, text, text, text, boolean) to service_role;

commit;

-- Minta API Supabase mengenali tabel dan fungsi baru
notify pgrst, 'reload schema';

-- Hasil pemeriksaan: kolom rls_aktif harus true di kedua baris, dan aturan_terbuka harus 0
select c.relname as tabel, c.relrowsecurity as rls_aktif,
  (select count(*) from pg_policies y where y.schemaname = 'public' and y.tablename = c.relname) as aturan_terbuka
from pg_class c
where c.oid in ('public.penerbit'::regclass, 'public.penerbit_arsip'::regclass)
order by 1;
