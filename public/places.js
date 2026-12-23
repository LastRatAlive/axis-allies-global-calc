// Rough position of each territory on the joined map (1280 wide, and it wraps around), used only to
// list the nearest ones first when marking captures. Read off the board by eye: not borders, not to scale.
const AT = `Norway 335 65, Denmark 308 118, Germany 363 143, Poland 390 143, Western Germany 308 175, Holland/Belgium 291 157, Greater Southern Germany 352 188, Slovakia/Hungary 382 190, Romania 415 205,
Northern Italy 333 222, Southern Italy 358 258, Albania 390 250, Libya 331 345, Tobruk 371 345, Ethiopia 461 440, Italian Somaliland 482 470, Sardinia 310 258, Sicily 341 278,
Japan 922 195, Korea 888 165, Manchuria 858 125, Kiangsu 810 250, Shantung 810 213, Jehol 797 165, Kiangsi 805 283, Kwangsi 763 318, Siam 730 380, Formosa 847 297, Iwo Jima 992 232, Okinawa 878 243, Hainan 804 362, Caroline Islands 1008 372, Marianas 972 300, Marshall Islands 1047 345, Palau Island 941 387,
Russia 535 140, Caucasus 520 255, Novgorod 460 75, Rostov 500 215, Ukraine 468 210, Volgograd 548 217, Western Ukraine 454 178, Archangel 496 70, Baltic States 417 118, Belarus 458 127, Bryansk 495 178, Eastern Poland 425 155, Karelia 440 45, Kazakhstan 600 240, Novosibirsk 617 125, Samara 588 170, Smolensk 495 133, Tambov 545 182, Urals 613 42, Vologda 556 83, Bessarabia 440 200, Nenetsia 549 23, Turkmenistan 583 273, Vyborg 420 78,
Amur 902 80, Buryatia 812 55, Evenkiyskiy 673 32, Sakha 867 30, Siberia 947 30, Soviet Far East 1024 28, Timguska 656 105, Yakut S.S.R. 774 32, Yenisey 721 42,
Eastern United States 40 205, Central United States 14 205, Central America 17 315, Southeastern Mexico 16 278, West Indies 67 282, Greenland 78 10, Western United States 1260 118, Alaska 1192 15, Mexico 1264 160, Philippines 880 375, Hawaiian Islands 1120 275, Aleutian Islands 1142 65, Guam 926 308, Johnston Island 1118 345, Line Islands 1217 355, Midway 1097 232, Wake Island 1060 285,
Anhwe 777 232, Chahar 758 187, Hopei 744 222, Hunan 757 285, Kansu 675 162, Kweichow 733 258, Shensi 705 222, Sikang 654 265, Suiyuan 721 177, Szechwan 682 290, Tsinghai 662 213, Yunnan 717 307,
United Kingdom 252 143, Scotland 238 107, Egypt 430 372, Alexandria 401 360, Trans-Jordan 446 338, Cyprus 447 300, Malta 342 310, Gibraltar 214 298, Iceland 194 30, Anglo-Egyptian Sudan 414 430, British Somaliland 495 440, Kenya 452 480, Tanganyika Territory 438 507, Belgian Congo 388 498, Rhodesia 400 543, South West Africa 367 560, Union of South Africa 398 565, Nigeria 306 440, Gold Coast 264 442, British Guiana 84 355,
Ontario 29 142, Quebec 62 122, Alberta/Saskatchewan/Manitoba 20 105, New Brunswick/Nova Scotia 103 155, Newfoundland/Labrador 97 112, Western Canada 1263 42,
West India 619 360, India 656 352, Ceylon 648 408, Burma 690 355, Shan State 709 378, Malaya 738 430, Borneo 815 430, Kwangtung 791 315, Fiji 1183 458, Gilbert Islands 1083 393, Samoa 1256 478,
New South Wales 980 530, New Zealand 1089 565, Queensland 974 507, Northern Territory 925 500, South Australia 926 535, Victoria 976 560, Western Australia 885 530, New Britain 1009 428, New Guinea 970 445, Solomon Islands 1034 450,
France 285 197, Southern France 277 235, Normandy/Bordeaux 251 205, Morocco 228 315, Algeria 263 330, Tunisia 300 325, French West Africa 245 402, French Central Africa 310 405, French Equatorial Africa 359 450, French Madagascar 482 545, Syria 466 308, French Guiana 100 362, French Indo-China 756 365, New Hebrides 1053 490,
Java 790 468, Sumatra 739 460, Celebes 849 432, Dutch New Guinea 938 445, Suriname 94 358,
Brazil 98 405, Greece 396 278, Crete 405 295, Yugoslavia 370 222, Persia 535 335, Eastern Persia 570 325, Northwest Persia 518 300, Eire 223 127, Finland 416 50, Iraq 493 325, Bulgaria 416 237,
Sweden 349 85, Spain 224 268, Portugal 200 270, Switzerland 313 203, Turkey 450 270, Saudi Arabia 499 380, Afghanistan 602 310, Angola 352 520, Mozambique 440 535, Liberia 225 435, Sierra Leone 210 425, Portuguese Guinea 190 385, Rio de Oro 190 330,
Argentina 50 480, Chile 44 440, Venezuela 68 345, Bolivia 55 412, Colombia 38 355, Ecuador 14 373, Paraguay 68 438, Peru 32 395, Uruguay 75 465,
Buyant-Uhaa 803 125, Central Mongolia 752 123, Dzavhan 735 93, Olgiy 697 108, Tsagaan-Olom 718 130, Ulaanbaatar 800 98`;
export const POSITION = new Map(AT.split(/,\s+/).map(s => { const [, name, x, y] = /^(.+) (\d+) (\d+)$/.exec(s); return [name, [Number(x), Number(y)]]; }));

const ALSO = { Germany: 'Berlin', 'Southern Italy': 'Rome', Poland: 'Warsaw', France: 'Paris', 'United Kingdom': 'London England', Novgorod: 'Leningrad', Volgograd: 'Stalingrad', Russia: 'Moscow', Egypt: 'Cairo', Ontario: 'Ottawa', 'Eastern United States': 'Washington',
  Japan: 'Tokyo', Kiangsu: 'Shanghai', Kwangtung: 'Hong Kong', Philippines: 'Manila', 'Hawaiian Islands': 'Hawaii Honolulu Pearl Harbor', 'Western United States': 'San Francisco California', India: 'Calcutta', 'New South Wales': 'Sydney', Formosa: 'Taiwan', Ceylon: 'Sri Lanka', Siam: 'Thailand', Persia: 'Iran', 'French Indo-China': 'Vietnam', Eire: 'Ireland' };
const plain = s => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Every typed word must start a word in the name, or in the city or modern name people use for it.
export const matches = (name, q) => { const words = plain(`${name} ${ALSO[name] || ''}`).split(' '); return plain(q).split(' ').every(w => words.some(x => x.startsWith(w))); };

function apart(a, b) {
  const [ax, ay] = POSITION.get(a), [bx, by] = POSITION.get(b), dx = Math.abs(ax - bx);
  return Math.hypot(Math.min(dx, 1280 - dx), ay - by);
}
// Nearest to your own territory first. Allied ground counts too, but further away, for attacks launched
// from there. unlikely(name) says which ones should sink down the list.
export function nearest(names, own, allied, unlikely) {
  const score = n => Math.min(...own.map(o => apart(n, o)), ...allied.map(o => apart(n, o) + 300)) + (unlikely(n) ? 150 : 0);
  return names.map(n => [score(n), n]).sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])).map(x => x[1]);
}
