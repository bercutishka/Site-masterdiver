import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadSite } from '../scripts/prerender.mjs';

const S = loadSite();
const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} ≠ ${b}`);

test('воздух: время на глубине и расход', () => {
  // 150 бар × 12 л = 1800 л; на 18 м расход 20 × 2,8 = 56 л/мин
  near(S.gasMinutes(200, 50, 12, 20, 18), 32.14);
  // 130 бар × 12 л за 45 мин на 12 м (2,2 ата)
  near(S.sacRate(130, 12, 45, 12), 15.76);
  near(S.thirdsTurn(210), 140);
});
test('найтрокс: MOD и эквивалентная глубина', () => {
  near(S.nitroxMod(32, 1.4), 33.75);
  near(S.nitroxMod(36, 1.4), 28.89);
  near(S.nitroxEad(32, 30), 24.43);
  near(S.nitroxEad(21, 18), 18);
});
test('адреса и экранирование', () => {
  assert.equal(S.slugify('Уши и давление: как продуваться правильно'), 'ushi-i-davlenie-kak-produvatsya-pravilno');
  assert.equal(S.esc('<b a="1">\'&'), '&lt;b a=&quot;1&quot;&gt;&#39;&amp;');
  assert.equal(S.ruDate('2026-01-07'), '7 янв 2026');
});
test('старые адреса статей не потерялись', () => {
  const slugs = S.posts.map(S.postSlug);
  for (const s of ['azot-dekompressiya-i-pochemu-my-vsplyvaem-medlenno', 'dahab-glazami-dayvmastera-marshrut-na-nedelyu', 'den-kogda-moya-naparnica-poteryala-soznanie-pod-vodoy',
    'kontrol-plavuchesti-5-oshibok-novichkov', 'krasnoe-more-dlya-novichka-5-mest-s-kotoryh-stoit-nachat', 'maska-kotoraya-ne-techet-i-ne-poteet',
    'panika-na-glubine-fiziologiya-i-kak-ee-prervat', 'peregruz-i-otkaz-kompensatora-pochemu-dayver-ne-vsplyl', 'pervyy-kompyuter-dlya-dayvinga-na-chto-smotret',
    'pravilo-tretey-skolko-vozduha-brat-pod-vodu', 'thistlegorm-korabl-kotoryy-stal-muzeem', 'ushi-i-davlenie-kak-produvatsya-pravilno']) assert.ok(slugs.includes(s), s);
});
