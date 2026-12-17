# Подключение массажной студии к Supabase

В архиве находятся готовые файлы сайта с интеграцией:
- `index.html`, `script.js` — клиентская часть;
- `admin.html`, `admin.js` — админ-панель с входом и CRUD;
- `supabase.js` — конфигурация клиента;
- `style.css`, `admin.css` — исходные стили без изменений.

## Перед публикацией

1. Откройте `supabase.js` и замените `https://supabase.co` на URL именно вашего проекта, например `https://ВАШ_PROJECT_REF.supabase.co`. Оставьте publishable/anon key, который вы предоставили.
2. В Supabase → Authentication → Users создайте пользователя администратора (email + пароль).
3. Добавьте его UUID в `public.admin_users`:
   `insert into public.admin_users (user_id) values ('UUID_ПОЛЬЗОВАТЕЛЯ');`
4. Убедитесь, что RLS-политики разрешают:
   - публичное чтение `services`, `promos`, `schedule_days`, `reviews`;
   - публичную вставку в `bookings` и `reviews`;
   - публичное обновление `schedule_days` при бронировании;
   - чтение `admin_users` только для авторизованного пользователя и только своей строки;
   - полный CRUD по `schedule_days`, `bookings`, `services`, `promos`, `reviews` только для администраторов.
5. Загрузите все файлы в корень репозитория GitHub Pages вместе с остальными изображениями проекта.

**Важно:** publishable/anon key предназначен для браузера; `service_role` key никогда не добавляйте в сайт.

## Важные технические замечания

- В админке услуги, акции и отзывы сохраняются по кнопке «Сохранить изменения»; добавление/редактирование/удаление сначала меняет локальный редактор.
- Расписание в админке при сохранении записывает все дни выбранного месяца в `schedule_days`.
- Для бронирования сначала резервируются выбранные значения через условное обновление JSONB-массива, затем создаётся строка `bookings`. Это снижает риск двойного бронирования одного и того же слота, но для строгой транзакционной гарантии при одновременных запросах из разных вкладок/устройств лучше перенести резервирование + insert в одну PostgreSQL RPC-функцию.
- Отмена записи удаляет строку из `bookings` и возвращает её время в `schedule_days`.
- В режиме «Для двоих» выбираются два соседних доступных времени; максимальное начало — 19:00.

## Проверка после настройки

1. Откройте сайт и проверьте, что услуги/акции/расписание/отзывы загружаются из Supabase.
2. Создайте тестовую запись и убедитесь, что запись появилась в `bookings`, а время исчезло из `available_slots`.
3. Откройте `admin.html`, войдите администратором, отмените тестовую запись и проверьте возврат времени.
4. Проверьте добавление, изменение и удаление по одной записи в каждом редакторе.

Если при загрузке появляются ошибки Supabase, сначала проверьте Project URL и соответствующие RLS policies в разделе Logs.


## Атомарное бронирование и отмена записи

Чтобы резервирование слотов и создание записи выполнялись одной транзакцией PostgreSQL (без гонки между двумя запросами из браузера), после создания таблиц выполните в Supabase SQL Editor следующий SQL. Клиентский код вызывает `create_booking_atomic` и `cancel_booking_atomic`.

```sql
create or replace function public.create_booking_atomic(p_booking jsonb)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day date := (p_booking->>'slot_date')::date;
  v_slots text[];
  v_needed text[];
  v_is_two boolean := coalesce((p_booking->>'is_for_two')::boolean, false);
begin
  v_needed := array[p_booking->>'slot_time'];
  if v_is_two then
    if coalesce(p_booking->>'second_slot_time', '') = ''
       or array_position(array['12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','20:30'], p_booking->>'slot_time') not between 1 and 8
       or array_position(array['12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','20:30'], p_booking->>'second_slot_time') <> array_position(array['12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','20:30'], p_booking->>'slot_time') + 1 then
      raise exception 'SLOT_UNAVAILABLE';
    end if;
    v_needed := array[p_booking->>'slot_time', p_booking->>'second_slot_time'];
  end if;

  select array(select jsonb_array_elements_text(available_slots))
    into v_slots
    from public.schedule_days
    where day = v_day
    for update;

  if v_slots is null or not (v_needed <@ v_slots) then
    raise exception 'SLOT_UNAVAILABLE';
  end if;

  update public.schedule_days
     set available_slots = to_jsonb(array(
           select slot from unnest(v_slots) as slot
           where not (slot = any(v_needed))
           order by array_position(array['12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','20:30'], slot)
         )),
         updated_at = now()
   where day = v_day;

  insert into public.bookings
    (slot_date, slot_time, second_slot_time, is_for_two, guest1_name, guest2_name, service_title, contact, comment)
  values
    (v_day, p_booking->>'slot_time', nullif(p_booking->>'second_slot_time',''), v_is_two,
     p_booking->>'guest1_name', nullif(p_booking->>'guest2_name',''), p_booking->>'service_title',
     p_booking->>'contact', nullif(p_booking->>'comment',''));
end;
$$;

create or replace function public.cancel_booking_atomic(p_booking_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_booking public.bookings%rowtype;
  v_slots text[];
begin
  if auth.uid() is null or not exists (
    select 1 from public.admin_users where user_id = auth.uid()
  ) then
    raise exception 'ADMIN_ONLY';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND'; end if;

  select array(select jsonb_array_elements_text(available_slots))
    into v_slots from public.schedule_days where day = v_booking.slot_date for update;
  if v_slots is null then v_slots := array[]::text[]; end if;
  v_slots := array(select slot from unnest(v_slots || array[v_booking.slot_time, v_booking.second_slot_time]) as slot
                   where slot is not null
                   order by array_position(array['12:00','13:00','14:00','15:00','16:00','17:00','18:00','19:00','20:00','20:30'], slot));

  insert into public.schedule_days(day, available_slots, updated_at)
  values (v_booking.slot_date, to_jsonb(v_slots), now())
  on conflict (day) do update set available_slots = excluded.available_slots, updated_at = now();

  delete from public.bookings where id = p_booking_id;
end;
$$;

revoke all on function public.create_booking_atomic(jsonb) from public;
grant execute on function public.create_booking_atomic(jsonb) to anon, authenticated;
revoke all on function public.cancel_booking_atomic(bigint) from public;
grant execute on function public.cancel_booking_atomic(bigint) to authenticated;
```

Функция создания записи атомарно блокирует строку дня, проверяет наличие одного или двух свободных слотов, удаляет их из `available_slots` и вставляет запись. Отмена доступна только UUID из `admin_users` и возвращает слоты в той же транзакции.
