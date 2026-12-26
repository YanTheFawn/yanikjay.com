// Signs a traveler meets in Japan, by place, most common first.
// 出(で)口(ぐち) gives each kanji's reading, or one reading for a group such as 切符(きっぷ).
// A sign may use kanji from outside the deck. Those show their reading, are explained in EXTRA, and are never counted as learned.

// `words` splits a sign that is not one dictionary word, as word|reading. `look` picks how a sign with no photo is drawn.

const s = (text, english, where, {words, look} = {}) => ({id: text.replace(/\([ぁ-んー]+\)/gu, ''), text, english, where, words: words?.split(' '), look});
/** The reading of a sign, all in kana. */
export const signReading = ({text}) => text.replace(/[\u4e00-\u9fff]+\(([ぁ-んー]+)\)/gu, '$1');
export const signKey = (sign) => `${sign.id}|${signReading(sign)}`;

export const PLACES = [
  {id: 'station', name: 'Station', signs: [
    s('出(で)口(ぐち)', 'exit', 'Yellow signs all over the station.'),
    s('入(いり)口(ぐち)', 'entrance', 'Doors, stairs and escalators.'),
    s('改(かい)札(さつ)口(ぐち)', 'ticket gates', 'Follow this one to leave the platforms.'),
    s('東(ひがし)口(ぐち)', 'east exit', 'Big stations name their exits by direction.'),
    s('西(にし)口(ぐち)', 'west exit', 'People arrange to meet at these exits.'),
    s('南(みなみ)口(ぐち)', 'south exit', 'Check which exit you need before you pass the gates.'),
    s('北(きた)口(ぐち)', 'north exit', 'The wrong exit can mean a long walk around.'),
    s('地(ち)下(か)鉄(てつ)', 'subway', 'Where one railway meets the underground lines.', {look: 'line'}),
    s('新(しん)幹(かん)線(せん)', 'bullet train', 'Follow the blue or green signs.', {look: 'line'}),
    s('各(かく)駅(えき)停(てい)車(しゃ)', 'local train, stops at every station', 'On departure boards and the front of trains.', {look: 'line'}),
    s('急(きゅう)行(こう)', 'express train', 'On departure boards. It skips the small stations.', {look: 'line'}),
    s('女(じょ)性(せい)専(せん)用(よう)車(しゃ)', 'women-only car', 'Pink markings on the platform, mostly for rush hour.', {look: 'pink'}),
    s('非(ひ)常(じょう)口(ぐち)', 'emergency exit', 'The green sign with a running figure.', {look: 'green'}),
  ]},
  {id: 'building', name: 'Station building', signs: [
    s('お手(て)洗(あら)い', 'toilet', 'The polite, everyday word for toilets.'),
    s('化(け)粧(しょう)室(しつ)', 'toilet, powder room', 'The fancier word, used in shops and hotels.'),
    s('男(おとこ)', 'man (for men)', 'On toilet doors and bathhouse curtains.', {look: 'blue'}),
    s('女(おんな)', 'woman (for women)', 'On toilet doors and bathhouse curtains.', {look: 'red'}),
    s('営(えい)業(ぎょう)中(ちゅう)', 'open for business', 'Hanging on the door of a shop or restaurant.'),
    s('準(じゅん)備(び)中(ちゅう)', 'in preparation, not yet open', 'The other side of the “open” sign.'),
    s('食(しょく)品(ひん)', 'food', 'Food halls are usually in the basement.'),
    s('地(ち)下(か)', 'underground (basement)', 'Floors below ground. B1 is the first one down.'),
    s('階(かい)段(だん)', 'stairs', 'Often beside the escalators.'),
    s('案(あん)内(ない)所(じょ)', 'information desk', 'Look for a “?” or an “i”.'),
    s('免(めん)税(ぜい)', 'tax exemption (tax-free)', 'Shops where visitors can buy without the tax.'),
  ]},
  {id: 'street', name: 'Street', signs: [
    s('止(と)まれ', 'stop', 'Red triangles, and painted on the road.', {look: 'red'}),
    s('居(い)酒(ざか)屋(や)', 'tavern (Japanese pub)', 'Red lanterns are usually nearby.', {look: 'red'}),
    s('薬(くすり)', 'medicine', 'Drugstores. They sell nearly everything else too.', {look: 'green'}),
    s('交(こう)番(ばん)', 'police box', 'A tiny police station. Good for directions.'),
    s('禁(きん)煙(えん)', 'no smoking', 'On streets, in restaurants and on trains.'),
    s('工(こう)事(じ)中(ちゅう)', 'under construction', 'Often with a cartoon worker bowing in apology.', {look: 'exit'}),
    s('駐(ちゅう)車(しゃ)場(じょう)', 'parking lot', 'Beside a big P.', {look: 'blue'}),
    s('立(たち)入(いり)禁(きん)止(し)', 'keep out', 'On fences, doors and tape.', {look: 'exit'}),
    s('飲(の)み放(ほう)題(だい)', 'all you can drink', 'Outside pubs, with a time limit and a price.'),
    s('焼(やき)肉(にく)', 'grilled meat', 'You cook it yourself at the table.'),
    s('定(てい)休(きゅう)日(び)', 'regular day off', 'The day of the week a shop is closed.'),
    s('年(ねん)中(じゅう)無(む)休(きゅう)', 'open all year', 'No days off at all.'),
  ]},
  {id: 'airport', name: 'Airport', signs: [
    s('到(とう)着(ちゃく)', 'arrival', 'The first sign you follow after landing.'),
    s('出(しゅっ)発(ぱつ)', 'departure', 'Upstairs, in most airports.'),
    s('入(にゅう)国(こく)審(しん)査(さ)', 'immigration', 'Where they check your passport.'),
    s('外(がい)国(こく)人(じん)', 'foreign nationals', 'The line for visitors at immigration.'),
    s('手(て)荷(に)物(もつ)', 'baggage', 'Followed by a word for collecting it or checking it in.'),
    s('税(ぜい)関(かん)', 'customs', 'The last check before the exit.'),
    s('両(りょう)替(がえ)', 'currency exchange', 'Counters and machines in the lobby.'),
    s('国(こく)際(さい)線(せん)', 'international flights', 'Check this before you pick a terminal.'),
    s('国(こく)内(ない)線(せん)', 'domestic flights', 'Flights within Japan.'),
    s('搭(とう)乗(じょう)口(ぐち)', 'boarding gate', 'Followed by your gate number.'),
  ]},
  {id: 'konbini', name: 'Convenience store', signs: [
    s('お茶(ちゃ)', 'tea', 'Half of the drinks fridge.'),
    s('水(みず)', 'water', 'On bottles of plain water.'),
    s('弁(べん)当(とう)', 'box lunch', 'They will offer to warm it up for you.'),
    s('新(しん)発(はつ)売(ばい)', 'new on sale', 'On shelf tags. There is something every week.'),
    s('半(はん)額(がく)', 'half price', 'Stickers on fresh food late in the day.', {look: 'exit'}),
    s('税(ぜい)込(こみ)', 'tax included', 'The bigger number on a price tag, the one you pay.'),
    s('鮭(さけ)', 'salmon', 'A safe first rice ball.'),
    s('梅(うめ)', 'pickled plum', 'A very sour rice ball.'),
    s('酒(さけ)', 'alcohol', 'On the sign outside, if the store sells it.', {look: 'blue'}),
    s('年(ねん)齢(れい)確(かく)認(にん)', 'age check', 'Touch the screen to say you are 20 or over.'),
    s('銀(ぎん)行(こう)', 'bank', 'Above the ATM, which takes foreign cards.', {look: 'green'}),
    s('押(お)す', 'push', 'On doors and buttons. Its partner is 引く, pull.'),
  ]},  {id: 'kabukicho', name: 'Kabukicho at night', scene: true, signs: [
    s('歌(か)舞(ぶ)伎(き)町(ちょう)一(いち)番(ばん)街(がい)', 'Kabukicho, first street', 'The red gate at the entrance to Tokyo’s biggest nightlife district.', {words: '歌舞伎|かぶき 町|ちょう 一番|いちばん 街|がい'}),
    s('お好(この)み焼(やき)', 'savory pancake', 'Cabbage, batter and whatever you like, cooked on a hot plate.'),
    s('全(ぜん)店(てん)営(えい)業(ぎょう)中(ちゅう)', 'every floor open for business', 'A whole building of places to go, all of them open.', {words: '全店|ぜんてん 営業中|えいぎょうちゅう'}),
    s('タイ国(こく)料(りょう)理(り)専(せん)門(もん)店(てん)', 'Thai restaurant', 'A place that cooks only Thai food.', {words: 'タイ国|タイこく 料理|りょうり 専門店|せんもんてん'}),
    s('韓(かん)国(こく)料(りょう)理(り)', 'Korean food', 'The same word for cooking as the Thai restaurant’s sign. Only the country has changed.', {words: '韓国|かんこく 料理|りょうり'}),
    s('東(とう)京(きょう)豚(とん)骨(こつ)らぁめん', 'Tokyo pork-bone ramen', 'The red kanji are the soup. The white brush letters say ramen.', {words: '東京|とうきょう 豚骨|とんこつ'}),
    s('自(じ)転(てん)車(しゃ)を除(のぞ)く', 'except bicycles', 'A small plate under a no-entry sign.', {words: '自転車|じてんしゃ 除く|のぞく'}),
  ]},
];

/** What kanji from outside the deck mean, in one or two words. */
export const EXTRA = Object.fromEntries(`改 renew,札 tag,地 ground,鉄 iron,新 new,幹 trunk,線 line,各 each,駅 station,停 halt,急 hurry,性 gender,専 specialty,用 use,非 un-,常 usual,洗 wash,化 change,粧 cosmetics,室 room,営 conduct,業 business,準 conform,備 provision,品 goods,階 storey,段 steps,案 plan,内 within,所 place,免 excuse,税 tax,止 stop,居 reside,酒 alcohol,屋 shop,薬 medicine,交 mingle,番 turn,禁 ban,煙 smoke,工 craft,事 matter,駐 stop-over,場 location,飲 drink,放 set free,題 topic,焼 bake,肉 meat,定 fix,無 nothing,到 reach,着 arrive,発 departure,審 judge,査 investigate,荷 load,物 thing,関 barrier,両 both,替 exchange,際 occasion,搭 board,乗 ride,茶 tea,弁 speech,当 hit,売 sell,額 amount,込 included,鮭 salmon,梅 plum,齢 age,確 confirm,認 recognize,銀 silver,押 push,歌 song,舞 dance,伎 skill,街 boulevard,好 like,全 whole,店 store,門 gate,料 materials,理 reason,韓 Korea,京 capital,豚 pork,骨 bone,自 oneself,転 revolve,除 exclude`
  .split(',').map((entry) => [entry[0], entry.slice(2)]));

/** Photos, cropped. `close` shows only the sign; `wide` shows where it was, with `box` around it: left, top, width, height in percent. */
export const PHOTOS = {
 "出口": {
  "close": "signs/exit3-close.jpg",
  "wide": "signs/exit3.jpg",
  "size": [
   900,
   506
  ],
  "box": [
   27.0,
   30.67,
   25.0,
   22.0
  ],
  "author": "運動会プロテインパワー",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Aomori_station_exit_guide_sign.jpg"
 },
 "非常口": {
  "close": "signs/em11-close.jpg",
  "wide": "signs/em11.jpg",
  "size": [
   900,
   596
  ],
  "box": [
   67.06,
   49.33,
   17.65,
   22.67
  ],
  "author": "GeoShira",
  "license": "Public domain",
  "link": "",
  "page": "https://commons.wikimedia.org/wiki/File:Japanese_Square_Old_Style_Exit_Sign.jpg"
 },
 "止まれ": {
  "close": "signs/rd3-close.jpg",
  "wide": "signs/rd3.jpg",
  "size": [
   900,
   675
  ],
  "box": [
   40.0,
   41.0,
   31.0,
   58.0
  ],
  "author": "運動会プロテインパワー",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Japanese_Stop_Marking_and_Sign.jpg"
 },
 "立入禁止": {
  "close": "signs/nrt7-close.jpg",
  "wide": "signs/nrt7.jpg",
  "size": [
   900,
   640
  ],
  "box": [
   33.33,
   41.25,
   33.33,
   10.87
  ],
  "author": "id_1325",
  "license": "CC BY 2.0",
  "link": "https://creativecommons.org/licenses/by/2.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Narita_airport_(2317424865).jpg"
 },
 "地下鉄": {
  "close": "signs/tyo6-close.jpg",
  "wide": "signs/tyo6.jpg",
  "size": [
   900,
   579
  ],
  "box": [
   66.43,
   29.67,
   10.14,
   5.83
  ],
  "author": "オオトリ(Ootori)",
  "license": "Public domain",
  "link": "",
  "page": "https://commons.wikimedia.org/wiki/File:JR-East_Tokyo_Sta_Signboard_1.JPG"
 },
 "新幹線": {
  "close": "signs/tyo3-close.jpg",
  "wide": "signs/tyo3.jpg",
  "size": [
   900,
   675
  ],
  "box": [
   62.5,
   27.73,
   20.0,
   10.0
  ],
  "author": "Takeshi Kuboki",
  "license": "CC BY 2.0",
  "link": "https://creativecommons.org/licenses/by/2.0/",
  "page": "https://commons.wikimedia.org/wiki/File:At_Tokyo_station_(3908740736).jpg"
 },
 "各駅停車": {
  "close": "signs/sjs2-close.jpg",
  "wide": "signs/sjs2.jpg",
  "size": [
   900,
   379
  ],
  "box": [
   24.74,
   40.83,
   22.63,
   12.0
  ],
  "author": "KimonBerlin",
  "license": "CC BY-SA 2.0",
  "link": "https://creativecommons.org/licenses/by-sa/2.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Shinjuku_station_(2064226311).jpg"
 },
 "南口": {
  "close": "signs/south1-close.jpg",
  "wide": "signs/south1.jpg",
  "size": [
   900,
   635
  ],
  "box": [
   40.0,
   35.63,
   6.71,
   4.37
  ],
  "author": "Hajime NAKANO",
  "license": "CC BY 2.0",
  "link": "https://creativecommons.org/licenses/by/2.0/",
  "page": "https://commons.wikimedia.org/wiki/File:%E6%96%B0%E5%AE%BF%E9%A7%85_%E5%8D%97%E5%8F%A3_(48597130796).jpg"
 },
 "歌舞伎町一番街": {
  "close": "signs/kabukicho-1-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   6.06,
   4.69,
   62.12,
   14.06
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "お好み焼": {
  "close": "signs/kabukicho-2-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   65.45,
   55.0,
   5.61,
   16.25
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "全店営業中": {
  "close": "signs/kabukicho-3-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   19.7,
   63.59,
   4.85,
   2.97
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "タイ国料理専門店": {
  "close": "signs/kabukicho-4-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   2.73,
   38.59,
   2.42,
   13.75
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "韓国料理": {
  "close": "signs/kabukicho-5-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   51.36,
   58.52,
   7.12,
   2.81
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "東京豚骨らぁめん": {
  "close": "signs/kabukicho-6-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   48.18,
   86.25,
   4.85,
   10.31
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "自転車を除く": {
  "close": "signs/kabukicho-7-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   90.61,
   79.06,
   6.82,
   3.13
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 },
 "焼肉": {
  "close": "signs/kabukicho-8-close.jpg",
  "wide": "signs/kabukicho.jpg",
  "size": [
   1800,
   1555
  ],
  "box": [
   51.21,
   53.12,
   7.42,
   5.31
  ],
  "author": "Basile Morin",
  "license": "CC BY-SA 4.0",
  "link": "https://creativecommons.org/licenses/by-sa/4.0/",
  "page": "https://commons.wikimedia.org/wiki/File:Kabukicho_red_gate_and_colorful_neon_street_signs_at_night,_Shinjuku,_Tokyo,_Japan.jpg"
 }
};
