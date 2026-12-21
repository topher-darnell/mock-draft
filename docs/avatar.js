// Big Head GM characters: one renderer for My GM, Career, College and the guessing games.
// Every part is cut from the same drawn character (gms/avatar-parts.webp, index in avatar-parts.json),
// lined up on one frame. Skin tone and team colors are painted in here: outfits, shoes and hats are
// drawn in pink (main color) and green (second color) and get swapped for the colors you pick.
(function () {
  "use strict";
  if (window.BHGAV) return;
  const ROOT = (document.currentScript && document.currentScript.src || "").replace(/avatar\.js.*$/, "");
  const V = "1";
  const INDEX = {"v":1,"S":0.85,"frame":[255,612],"parts":[{"cat":"head","n":"Head","lv":0,"o":[18,81],"r":[1341,1035,215,222]},{"cat":"face","n":"Classic","lv":0,"r":null},{"cat":"face","n":"Big nose","lv":0,"o":[46,150],"r":[1855,2554,164,146]},{"cat":"face","n":"Side nose","lv":3,"o":[46,150],"r":[0,2727,164,146]},{"cat":"face","n":"Button nose","lv":3,"o":[46,150],"r":[166,2727,164,146]},{"cat":"face","n":"Round face","lv":5,"o":[46,150],"r":[332,2727,164,146]},{"cat":"face","n":"Freckles","lv":5,"o":[46,150],"r":[498,2727,164,146]},{"cat":"face","n":"Rosy cheeks","lv":6,"o":[46,150],"r":[664,2727,164,146]},{"cat":"face","n":"Scar","lv":7,"o":[46,150],"r":[830,2727,164,146]},{"cat":"face","n":"Bulb nose","lv":8,"o":[46,150],"r":[996,2727,164,146]},{"cat":"face","n":"Hook nose","lv":9,"o":[46,150],"r":[1162,2727,164,146]},{"cat":"face","n":"Wide nose","lv":11,"o":[46,150],"r":[1328,2727,164,146]},{"cat":"face","n":"Small nose","lv":12,"o":[46,150],"r":[1494,2727,164,146]},{"cat":"face","n":"Light freckles","lv":13,"o":[46,150],"r":[1660,2727,164,146]},{"cat":"face","n":"Lots of freckles","lv":15,"o":[46,150],"r":[1826,2727,164,146]},{"cat":"face","n":"Blush","lv":16,"o":[46,150],"r":[0,2875,164,146]},{"cat":"face","n":"Cheek scar","lv":18,"o":[46,150],"r":[166,2875,164,146]},{"cat":"face","n":"Dimples","lv":20,"o":[46,150],"r":[332,2875,164,146]},{"cat":"mood","n":"happy","lv":0,"o":[46,116],"r":[837,2372,164,173]},{"cat":"mood","n":"sad","lv":0,"o":[46,116],"r":[1003,2372,164,173]},{"cat":"mood","n":"mad","lv":0,"o":[46,116],"r":[1169,2372,164,173]},{"cat":"mood","n":"shocked","lv":0,"o":[46,116],"r":[1335,2372,164,173]},{"cat":"mood","n":"smirk","lv":0,"o":[46,116],"r":[1501,2372,164,173]},{"cat":"hair","n":"Bald","lv":0,"r":null},{"cat":"hair","n":"Curly top","lv":0,"o":[34,61],"r":[816,3023,187,114]},{"cat":"hair","n":"Fade","lv":0,"o":[33,72],"r":[1121,3023,189,110]},{"cat":"hair","n":"Bleached curls","lv":6,"o":[33,56],"r":[1110,2875,190,136]},{"cat":"hair","n":"Waves","lv":2,"o":[32,71],"r":[1302,2875,193,127]},{"cat":"hair","n":"High top","lv":3,"o":[27,31],"r":[720,2875,200,140]},{"cat":"hair","n":"Flat top","lv":5,"o":[33,46],"r":[199,3023,189,118]},{"cat":"hair","n":"Pompadour","lv":4,"o":[27,40],"r":[1421,2554,202,152]},{"cat":"hair","n":"Blond swoop","lv":7,"o":[20,41],"r":[1005,2554,212,157]},{"cat":"hair","n":"Twists","lv":2,"o":[19,63],"r":[390,3023,216,117]},{"cat":"hair","n":"Locs","lv":4,"o":[12,75],"r":[1779,742,230,237]},{"cat":"hair","n":"Cornrows","lv":3,"o":[42,87],"r":[1680,3023,170,87]},{"cat":"hair","n":"Beaded braids","lv":8,"o":[21,78],"r":[0,1035,218,233]},{"cat":"hair","n":"Afro","lv":6,"o":[12,29],"r":[1558,1035,229,222]},{"cat":"hair","n":"Curls","lv":1,"o":[29,47],"r":[0,3023,197,119]},{"cat":"hair","n":"Mohawk","lv":12,"o":[68,25],"r":[1005,3023,114,111]},{"cat":"hair","n":"Spiky","lv":9,"o":[35,36],"r":[922,2875,186,139]},{"cat":"hair","n":"Long straight","lv":10,"o":[18,80],"r":[1807,397,221,296]},{"cat":"hair","n":"Long wavy","lv":11,"o":[12,79],"r":[1548,742,229,243]},{"cat":"hair","n":"Man bun","lv":9,"o":[28,26],"r":[1129,1035,210,224]},{"cat":"hair","n":"Ponytail","lv":10,"o":[30,87],"r":[0,742,209,291]},{"cat":"hair","n":"Messy","lv":1,"o":[12,26],"r":[447,1035,229,225]},{"cat":"hair","n":"Swoop","lv":8,"o":[14,48],"r":[1625,2554,228,149]},{"cat":"hair","n":"Mullet","lv":14,"o":[18,39],"r":[211,742,220,284]},{"cat":"hair","n":"Blond curls","lv":13,"o":[28,36],"r":[1219,2554,200,156]},{"cat":"hair","n":"Balding","lv":0,"o":[19,92],"r":[784,2554,219,158]},{"cat":"hair","n":"Receding","lv":0,"o":[22,75],"r":[195,2372,216,175]},{"cat":"hair","n":"Silver slick","lv":15,"o":[18,63],"r":[1759,2156,220,186]},{"cat":"hair","n":"Silver part","lv":15,"o":[26,74],"r":[413,2372,212,175]},{"cat":"hair","n":"Buzz cut","lv":0,"o":[19,86],"r":[398,2554,220,165]},{"cat":"hair","n":"Blue curls","lv":22,"o":[16,47],"r":[0,2156,225,214]},{"cat":"hair","n":"Locs & band","lv":16,"o":[13,49],"r":[1364,397,228,318]},{"cat":"hair","n":"Top knot","lv":12,"o":[31,17],"r":[0,2372,193,180]},{"cat":"beard","n":"None","lv":0,"r":null},{"cat":"beard","n":"Stubble","lv":0,"r":null},{"cat":"beard","n":"Thin mustache","lv":2,"r":null},{"cat":"beard","n":"Mustache","lv":5,"o":[74,233],"r":[280,3324,109,39]},{"cat":"beard","n":"Goatee","lv":3,"o":[95,254],"r":[209,3324,69,46]},{"cat":"beard","n":"Short beard","lv":6,"o":[53,244],"r":[198,3144,145,56]},{"cat":"beard","n":"Full beard","lv":9,"o":[46,235],"r":[1852,3023,166,84]},{"cat":"beard","n":"Chinstrap","lv":7,"o":[53,250],"r":[558,3144,132,50]},{"cat":"beard","n":"Gray beard","lv":14,"o":[44,227],"r":[1312,3023,172,103]},{"cat":"extra","n":"None","lv":0,"r":null},{"cat":"extra","n":"Eye black","lv":2,"r":null},{"cat":"extra","n":"Nose bandage","lv":4,"o":[99,233],"r":[527,3324,59,19]},{"cat":"extra","n":"Black eye","lv":8,"o":[37,75],"r":[1667,2372,162,171]},{"cat":"extra","n":"Face paint","lv":6,"o":[61,237],"r":[391,3324,134,25]},{"cat":"extra","n":"Tear tattoo","lv":12,"r":null},{"cat":"extra","n":"Ear studs","lv":5,"r":null},{"cat":"extra","n":"Sweatband","lv":3,"o":[30,109],"r":[0,3144,196,75]},{"cat":"extra","n":"Toothpick","lv":7,"r":null},{"cat":"glasses","n":"None","lv":0,"r":null},{"cat":"glasses","n":"Round glasses","lv":0,"o":[45,75],"r":[1831,2372,193,171]},{"cat":"glasses","n":"Square glasses","lv":1,"o":[36,72],"r":[0,2554,202,171]},{"cat":"glasses","n":"Sunglasses","lv":2,"o":[18,68],"r":[433,742,220,260]},{"cat":"glasses","n":"Gold aviators","lv":18,"o":[46,75],"r":[204,2554,192,168]},{"cat":"glasses","n":"Sport shades","lv":11,"o":[30,75],"r":[627,2372,208,175]},{"cat":"glasses","n":"Readers","lv":4,"o":[42,141],"r":[620,2554,162,165]},{"cat":"glasses","n":"Ski goggles","lv":13,"o":[23,68],"r":[1698,2875,207,120]},{"cat":"glasses","n":"Star glasses","lv":21,"o":[23,76],"r":[1594,397,211,313]},{"cat":"hat","n":"None","lv":0,"r":null},{"cat":"hat","n":"Ball cap","lv":3,"o":[25,38],"r":[439,2156,213,207]},{"cat":"hat","n":"Backwards cap","lv":4,"o":[28,46],"r":[1107,2156,210,197]},{"cat":"hat","n":"Beanie","lv":1,"o":[16,0],"r":[654,2156,225,207]},{"cat":"hat","n":"Bucket hat","lv":5,"o":[17,46],"r":[881,2156,224,199]},{"cat":"hat","n":"Visor","lv":2,"o":[24,53],"r":[1319,2156,214,196]},{"cat":"hat","n":"Fedora","lv":9,"o":[13,25],"r":[452,1270,225,220]},{"cat":"hat","n":"Flat cap","lv":6,"o":[15,49],"r":[1535,2156,222,196]},{"cat":"hat","n":"Trucker hat","lv":4,"o":[24,24],"r":[1789,1035,214,222]},{"cat":"hat","n":"Headband","lv":2,"o":[28,57],"r":[460,397,212,338]},{"cat":"hat","n":"Bandana","lv":5,"o":[12,55],"r":[232,397,226,340]},{"cat":"hat","n":"Beret","lv":8,"o":[14,38],"r":[220,1035,225,227]},{"cat":"hat","n":"Newsboy cap","lv":7,"o":[16,43],"r":[0,1270,227,221]},{"cat":"hat","n":"Earmuffs","lv":6,"o":[13,62],"r":[1134,397,228,333]},{"cat":"hat","n":"Trapper hat","lv":10,"o":[13,46],"r":[1648,0,230,349]},{"cat":"hat","n":"Coach headset","lv":12,"o":[16,41],"r":[1416,0,230,354]},{"cat":"hat","n":"Sweatband visor","lv":3,"o":[15,61],"r":[904,397,228,334]},{"cat":"hat","n":"Top hat","lv":14,"o":[15,0],"r":[655,742,224,254]},{"cat":"hat","n":"Hard hat","lv":9,"o":[18,29],"r":[678,1035,221,225]},{"cat":"hat","n":"Grad cap","lv":11,"o":[16,31],"r":[901,1035,226,225]},{"cat":"hat","n":"Viking helmet","lv":17,"o":[17,6],"r":[881,742,222,250]},{"cat":"hat","n":"Propeller cap","lv":13,"o":[28,36],"r":[227,2156,210,213]},{"cat":"hat","n":"Party hat","lv":8,"o":[21,0],"r":[1105,742,218,249]},{"cat":"hat","n":"Pirate hat","lv":16,"o":[16,32],"r":[1726,1935,225,217]},{"cat":"hat","n":"Chef hat","lv":12,"o":[17,0],"r":[1325,742,221,245]},{"cat":"hat","n":"Football helmet","lv":19,"o":[12,52],"r":[0,397,230,343]},{"cat":"hat","n":"Knight helmet","lv":23,"o":[9,0],"r":[0,0,238,395]},{"cat":"hat","n":"Wizard hat","lv":22,"o":[11,0],"r":[240,0,236,395]},{"cat":"hat","n":"Halo","lv":30,"o":[12,0],"r":[715,0,232,393]},{"cat":"hat","n":"Santa hat","lv":10,"o":[12,17],"r":[949,0,231,378]},{"cat":"hat","n":"Jester hat","lv":18,"o":[10,0],"r":[478,0,235,395]},{"cat":"hat","n":"Fishing hat","lv":7,"o":[13,33],"r":[1182,0,232,362]},{"cat":"hat","n":"Laurel wreath","lv":25,"o":[13,57],"r":[674,397,228,338]},{"cat":"hat","n":"Ref cap","lv":11,"o":[27,58],"r":[1497,2875,199,125]},{"cat":"hat","n":"Crown","lv":40,"o":[23,41],"r":[608,3023,206,116]},{"cat":"hat","n":"Space helmet","lv":35,"o":[15,70],"r":[229,1270,221,221]},{"cat":"hat","n":"Cowboy hat","lv":14,"o":[17,53],"r":[498,2875,220,145]},{"cat":"outfit","n":"Suit & tie","lv":0,"o":[22,284],"r":[679,1270,210,219]},{"cat":"outfit","n":"Three-piece suit","lv":3,"o":[22,284],"r":[891,1270,210,219]},{"cat":"outfit","n":"Bow tie suit","lv":4,"o":[22,284],"r":[1103,1270,210,219]},{"cat":"outfit","n":"Blazer & jeans","lv":0,"o":[22,284],"r":[1315,1270,210,219]},{"cat":"outfit","n":"Tuxedo","lv":8,"o":[22,284],"r":[1527,1270,210,219]},{"cat":"outfit","n":"Sweater vest","lv":2,"o":[23,284],"r":[1739,1270,209,219]},{"cat":"outfit","n":"Polo & khakis","lv":0,"o":[21,284],"r":[0,1493,212,219]},{"cat":"outfit","n":"Quarter-zip","lv":1,"o":[22,284],"r":[214,1493,210,219]},{"cat":"outfit","n":"Hoodie","lv":0,"o":[21,284],"r":[426,1493,212,219]},{"cat":"outfit","n":"Windbreaker","lv":2,"o":[21,284],"r":[640,1493,212,219]},{"cat":"outfit","n":"Puffer vest","lv":3,"o":[21,284],"r":[854,1493,212,219]},{"cat":"outfit","n":"Polo & lanyard","lv":1,"o":[20,284],"r":[1068,1493,212,219]},{"cat":"outfit","n":"Track suit","lv":4,"o":[21,284],"r":[1282,1493,211,219]},{"cat":"outfit","n":"Parka","lv":6,"o":[16,284],"r":[1495,1493,219,219]},{"cat":"outfit","n":"Headset half-zip","lv":9,"o":[21,284],"r":[1716,1493,212,219]},{"cat":"outfit","n":"Button-up & shorts","lv":5,"o":[21,284],"r":[0,1714,212,219]},{"cat":"outfit","n":"Letterman","lv":7,"o":[23,284],"r":[214,1714,210,219]},{"cat":"outfit","n":"Flannel","lv":2,"o":[22,284],"r":[426,1714,210,219]},{"cat":"outfit","n":"Hawaiian shirt","lv":6,"o":[21,284],"r":[638,1714,211,219]},{"cat":"outfit","n":"Denim jacket","lv":5,"o":[22,284],"r":[851,1714,210,219]},{"cat":"outfit","n":"Leather jacket","lv":12,"o":[22,284],"r":[1063,1714,213,219]},{"cat":"outfit","n":"Overalls","lv":8,"o":[22,284],"r":[1278,1714,213,219]},{"cat":"outfit","n":"Cardigan","lv":4,"o":[22,284],"r":[1493,1714,209,219]},{"cat":"outfit","n":"Striped tee","lv":1,"o":[23,284],"r":[1704,1714,209,219]},{"cat":"outfit","n":"Jersey","lv":0,"o":[21,284],"r":[0,1935,212,219]},{"cat":"outfit","n":"Referee","lv":10,"o":[21,284],"r":[214,1935,213,219]},{"cat":"outfit","n":"Pajamas & robe","lv":13,"o":[21,284],"r":[429,1935,215,219]},{"cat":"outfit","n":"Tank & gold chain","lv":15,"o":[22,284],"r":[646,1935,210,219]},{"cat":"outfit","n":"King's robe","lv":40,"o":[16,284],"r":[858,1935,217,219]},{"cat":"outfit","n":"Superhero","lv":30,"o":[17,284],"r":[1077,1935,216,219]},{"cat":"outfit","n":"Astronaut","lv":35,"o":[16,284],"r":[1295,1935,217,219]},{"cat":"outfit","n":"Cowboy","lv":14,"o":[22,284],"r":[1514,1935,210,219]},{"cat":"shoes","n":"Dress shoes","lv":0,"o":[26,496],"r":[411,3221,202,49]},{"cat":"shoes","n":"Loafers","lv":2,"o":[30,496],"r":[615,3221,192,49]},{"cat":"shoes","n":"Running shoes","lv":0,"o":[21,496],"r":[692,3144,211,50]},{"cat":"shoes","n":"Cleats","lv":3,"o":[24,496],"r":[809,3221,204,49]},{"cat":"shoes","n":"Slides & socks","lv":1,"o":[26,496],"r":[1015,3221,201,49]},{"cat":"shoes","n":"Cowboy boots","lv":6,"o":[24,496],"r":[905,3144,205,50]},{"cat":"shoes","n":"Work boots","lv":2,"o":[26,496],"r":[1112,3144,203,50]},{"cat":"shoes","n":"Hiking boots","lv":4,"o":[28,496],"r":[1218,3221,199,49]},{"cat":"shoes","n":"Boat shoes","lv":3,"o":[26,496],"r":[1419,3221,203,49]},{"cat":"shoes","n":"Chelsea boots","lv":5,"o":[27,496],"r":[1624,3221,203,49]},{"cat":"shoes","n":"Slip-ons","lv":0,"o":[23,496],"r":[1829,3221,208,49]},{"cat":"shoes","n":"Basketball shoes","lv":6,"o":[24,496],"r":[0,3273,207,49]},{"cat":"shoes","n":"House slippers","lv":4,"o":[23,496],"r":[209,3273,209,49]},{"cat":"shoes","n":"Rain boots","lv":7,"o":[28,496],"r":[1317,3144,202,50]},{"cat":"shoes","n":"Flip-flops","lv":1,"o":[25,496],"r":[420,3273,202,49]},{"cat":"shoes","n":"Sandals & socks","lv":8,"o":[27,496],"r":[624,3273,200,49]},{"cat":"shoes","n":"Clogs","lv":5,"o":[27,496],"r":[826,3273,202,49]},{"cat":"shoes","n":"Moccasins","lv":3,"o":[25,496],"r":[1030,3273,205,49]},{"cat":"shoes","n":"Golf shoes","lv":6,"o":[24,496],"r":[1521,3144,211,50]},{"cat":"shoes","n":"Skate shoes","lv":2,"o":[23,496],"r":[1237,3273,207,49]},{"cat":"shoes","n":"Snow boots","lv":7,"o":[22,496],"r":[1734,3144,208,50]},{"cat":"shoes","n":"Combat boots","lv":8,"o":[21,496],"r":[1446,3273,210,49]},{"cat":"shoes","n":"Roller skates","lv":18,"o":[16,496],"r":[345,3144,211,51]},{"cat":"shoes","n":"Football slippers","lv":12,"o":[22,496],"r":[0,3221,210,50]},{"cat":"shoes","n":"Rocket boots","lv":35,"o":[30,496],"r":[1486,3023,192,88]},{"cat":"shoes","n":"Ice skates","lv":16,"o":[28,496],"r":[212,3221,197,50]},{"cat":"shoes","n":"Knight boots","lv":25,"o":[23,496],"r":[1658,3273,207,49]},{"cat":"shoes","n":"Snakeskin boots","lv":20,"o":[23,496],"r":[0,3324,207,49]}],"skins":[[253,219,193],[241,195,154],[223,173,126],[209,157,112],[194,134,90],[168,122,89],[135,96,66],[97,68,48]],"base":[254,215,178]};   // filled in from gms/avatar-parts.json by mockdraft/avatar_index.py
  const A = { img: null, data: null, cache: {}, wait: [], loading: false };
  function setData(d) { A.data = d; A.byCat = {}; for (const p of d.parts) (A.byCat[p.cat] = A.byCat[p.cat] || []).push(p); }
  if (INDEX) setData(INDEX);
  const CATS = ["skin", "face", "hair", "beard", "extra", "glasses", "hat", "outfit", "shoes", "col"];
  const SKIN_NAMES = ["Light", "Fair", "Peach", "Tan", "Olive", "Brown", "Deep", "Dark"];
  // colors: [name, main, second, level]
  const COLORS = [["Big Head", "#1B2A44", "#F2A93B", 0],
    ["Cardinals", "#97233F", "#FFFFFF", 0], ["Falcons", "#A71930", "#FFFFFF", 0], ["Ravens", "#241773", "#9E7C0C", 0], ["Bills", "#00338D", "#C60C30", 0],
    ["Panthers", "#101820", "#0085CA", 0], ["Bears", "#0B162A", "#C83803", 0], ["Bengals", "#FB4F14", "#000000", 0], ["Browns", "#311D00", "#FF3C00", 0],
    ["Cowboys", "#041E42", "#FFFFFF", 0], ["Broncos", "#FB4F14", "#002244", 0], ["Lions", "#0076B6", "#FFFFFF", 0], ["Packers", "#203731", "#FFB612", 0],
    ["Texans", "#03202F", "#A71930", 0], ["Colts", "#002C5F", "#FFFFFF", 0], ["Jaguars", "#006778", "#D7A22A", 0], ["Chiefs", "#E31837", "#FFB81C", 0],
    ["Raiders", "#000000", "#A5ACAF", 0], ["Chargers", "#0080C6", "#FFC20E", 0], ["Rams", "#003594", "#FFD100", 0], ["Dolphins", "#008E97", "#FC4C02", 0],
    ["Vikings", "#4F2683", "#FFC62F", 0], ["Patriots", "#002244", "#C60C30", 0], ["Saints", "#101820", "#D3BC8D", 0], ["Giants", "#0B2265", "#A71930", 0],
    ["Jets", "#125740", "#FFFFFF", 0], ["Eagles", "#004C54", "#A5ACAF", 0], ["Steelers", "#101820", "#FFB612", 0], ["49ers", "#AA0000", "#B3995D", 0],
    ["Seahawks", "#002244", "#69BE28", 0], ["Buccaneers", "#D50A0A", "#FFFFFF", 0], ["Titans", "#0C2340", "#4B92DB", 0], ["Commanders", "#5A1414", "#FFB612", 0],
    ["All white", "#F4F4F4", "#C9CED6", 6], ["Blackout", "#1A1A1A", "#3A3A3A", 9], ["Hot pink", "#FF4FA3", "#FFFFFF", 12], ["Solid gold", "#D4AF37", "#FFF1B8", 25]];
  const TEAM_COL = { ARI: 1, ATL: 2, BAL: 3, BUF: 4, CAR: 5, CHI: 6, CIN: 7, CLE: 8, DAL: 9, DEN: 10, DET: 11, GB: 12, HOU: 13, IND: 14, JAX: 15, KC: 16,
    LV: 17, LAC: 18, LAR: 19, MIA: 20, MIN: 21, NE: 22, NO: 23, NYG: 24, NYJ: 25, PHI: 26, PIT: 27, SF: 28, SEA: 29, TB: 30, TEN: 31, WAS: 32 };
  const MOOD = { neutral: null, focused: null, happy: "happy", sad: "sad", disappointed: "sad", mad: "mad", angry: "mad", shocked: "shocked", trade: "smirk", smirk: "smirk" };
  const DEFAULT = { skin: 1, face: 0, hair: 2, beard: 0, extra: 0, glasses: 0, hat: 0, outfit: 0, shoes: 0, col: 0 };

  function load(cb) {
    if (A.img) { cb && cb(); return; }
    if (cb) A.wait.push(cb);
    if (A.loading) return;
    A.loading = true;
    const done = () => { if (!A.img || !A.data) return; const w = A.wait.splice(0); w.forEach((f) => { try { f(); } catch (e) { /* keep going */ } }); };
    if (!A.data) fetch(ROOT + "gms/avatar-parts.json?v=" + V).then((r) => r.json()).then((d) => { setData(d); done(); }).catch(() => { A.loading = false; });
    const im = new Image();
    im.onload = () => { A.img = im; done(); };
    im.onerror = () => { A.loading = false; };
    im.src = ROOT + "gms/avatar-parts.webp?v=" + V;
  }
  const ready = () => !!(A.img && A.data);
  // the choices in each slot (after the sheet loads); every option: {n: name, lv: rarity level}
  function opts(cat) {
    if (cat === "skin") return SKIN_NAMES.map((n, i) => ({ n, lv: 0, c: A.data ? rgbHex(A.data.skins[i]) : "#e8b48a" }));
    if (cat === "col") return COLORS.map(([n, c1, c2, lv]) => ({ n, lv, c: c1, c2 }));
    return A.byCat && A.byCat[cat] ? A.byCat[cat].map((p) => ({ n: p.n, lv: p.lv })) : [];
  }
  const rgbHex = (a) => "#" + a.map((v) => v.toString(16).padStart(2, "0")).join("");
  const hexRgb = (h) => { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); };

  // ---- pixel painting (same rules the GM pictures were made with) ----
  function hsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 30; if (h < 0) h += 180; }
    return [h, mx ? (d / mx) * 255 : 0, mx];
  }
  function paintSkin(ctx, w, h, tone, smax) {
    if (tone == null) return;
    const base = A.data.base, t = A.data.skins[tone] || base, f = [t[0] / base[0], t[1] / base[1], t[2] / base[2]];
    if (Math.abs(f[0] - 1) + Math.abs(f[1] - 1) + Math.abs(f[2] - 1) < 0.02) return;
    const im = ctx.getImageData(0, 0, w, h), p = im.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 8) continue;
      const [H, S, Vv] = hsv(p[i], p[i + 1], p[i + 2]);
      if (H >= 3 && H <= 26 && S >= 25 && S <= smax && Vv >= 110) {
        p[i] = Math.min(255, p[i] * f[0]); p[i + 1] = Math.min(255, p[i + 1] * f[1]); p[i + 2] = Math.min(255, p[i + 2] * f[2]);
      }
    }
    ctx.putImageData(im, 0, 0);
  }
  function paintTeam(ctx, w, h, c1, c2) {
    const m = hexRgb(c1).map((v) => Math.max(v, 38)), s2 = hexRgb(c2).map((v) => Math.max(v, 38));
    const im = ctx.getImageData(0, 0, w, h), p = im.data;
    for (let i = 0; i < p.length; i += 4) {
      if (p[i + 3] < 8) continue;
      const [H, S, Vv] = hsv(p[i], p[i + 1], p[i + 2]), s = S / 255;
      if (s <= 0.3) continue;
      const col = H >= 138 && H <= 165 ? m : H >= 42 && H <= 78 ? s2 : null;
      if (!col) continue;
      const k = Math.min(1, (s - 0.3) / 0.55), vv = Vv / 255;
      for (let c = 0; c < 3; c++) p[i + c] = k * col[c] * vv + (1 - k) * vv * 255;
    }
    ctx.putImageData(im, 0, 0);
  }

  // ---- drawing a look ----
  // look: {skin, face, hair, beard, extra, glasses, hat, outfit, shoes, col} (indexes), or c1/c2 to force colors
  // o: {mood, head (square head-and-shoulders crop), scale (pixels per frame pixel, default 1), raw (return the canvas), box ([x, y, w, h] crop in frame units)}
  // frame units: the character's eyes sit at (150, 240), feet at y 640; the whole-body crop is x -100..400, y -20..700
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }
  function render(look, o) {
    if (!ready()) return null;
    o = o || {};
    const L = Object.assign({}, DEFAULT, look || {});
    const col = COLORS[L.col] || COLORS[0], c1 = L.c1 || col[1], c2 = L.c2 || col[2];
    const mood = MOOD[o.mood] || null, k = o.scale || 1;
    const key = JSON.stringify([L, c1, c2, mood, !!o.head, k, o.box || 0]);
    if (A.cache[key] && !o.raw) return A.cache[key];
    const S = A.data.S, FW = A.data.frame[0], FH = A.data.frame[1];
    const part = (x, cat, i) => {
      const list = A.byCat[cat]; if (!list) return;
      const p = list[Math.max(0, Math.min(list.length - 1, i | 0))];
      if (p && p.r) x.drawImage(A.img, p.r[0], p.r[1], p.r[2], p.r[3], p.o[0], p.o[1], p.r[2], p.r[3]);
    };
    const byName = (cat, n) => (A.byCat[cat] || []).findIndex((p) => p.n === n);
    // 1. body and face (skin painted with the wide rule)
    const a = canvas(FW, FH), ax = a.getContext("2d");
    part(ax, "outfit", L.outfit); part(ax, "shoes", L.shoes); part(ax, "head", 0);
    if (L.face > 0) part(ax, "face", L.face);
    if (mood) { const mi = byName("mood", mood); if (mi >= 0) part(ax, "mood", mi); }
    paintSkin(ax, FW, FH, L.skin, 175);
    // 2. hair, beard, extras, glasses (narrow skin rule so blond hair stays blond)
    const b = canvas(FW, FH), bx = b.getContext("2d");
    if (L.beard > 0) part(bx, "beard", L.beard);
    if (L.extra > 0) part(bx, "extra", L.extra);
    if (L.glasses > 0) part(bx, "glasses", L.glasses);
    if (L.hair > 0) part(bx, "hair", L.hair);
    paintSkin(bx, FW, FH, L.skin, 125);
    ax.drawImage(b, 0, 0);
    if (L.hat > 0) part(ax, "hat", L.hat);
    paintTeam(ax, FW, FH, c1, c2);
    // 3. crop: whole body (500 x 720 frame units) or a square head and shoulders (420 x 420)
    const box = o.box || (o.head ? [-70, -45, 440, 440] : [-100, -20, 500, 720]);
    const out = canvas(Math.round(box[2] * S * k), Math.round(box[3] * S * k)), ox = out.getContext("2d");
    ox.imageSmoothingQuality = "high";
    ox.drawImage(a, -box[0] * S * k, -box[1] * S * k, FW * k, FH * k);
    if (o.raw) return out;                       // the canvas itself, to draw on (numbers on a jersey)
    return (A.cache[key] = out.toDataURL("image/png"));
  }
  // a made-up look from a seed (same seed, same person): for players, rivals, family, coaches
  function seeded(seed, older) {
    let h = 2166136261;
    for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    const r = (n) => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % n); };
    return randomLook(r, older);
  }
  const HAIR_PLAIN = [1, 2, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 21, 22, 28, 29];
  const OUT_PLAIN = [0, 1, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 20, 22, 23];
  function randomLook(r, older) {
    r = r || ((n) => Math.floor(Math.random() * n));
    const pick = (a) => a[r(a.length)];
    return { skin: r(8), face: pick([0, 0, 0, 1, 3, 4, 5, 6, 8, 11, 12, 16]), hair: older ? pick([25, 26, 27, 28, 29, 3, 8, 23]) : pick(HAIR_PLAIN),
      beard: older ? 1 + r(8) : pick([0, 0, 0, 1, 1, 4, 5, 7]), extra: 0, glasses: pick([0, 0, 0, 0, 0, 1, 2, 3]), hat: 0,
      outfit: pick(OUT_PLAIN), shoes: r(4), col: r(COLORS.length - 4) };
  }
  // old Career/College looks {skin 0-5, top, eyes, brows, mouth, beard 0-5, glasses 0-4, outfit 0-7} -> the new parts
  function fromOld(o) {
    if (!o || typeof o !== "object") return Object.assign({}, DEFAULT);
    if (o.v === 2) return o;
    const top = o.top | 0;
    const hairMap = [21, 14, 18, 10, 6, 12, 13, 2, 16];      // messy, short curls, wavy, locs, flat top, braids, big curls, low cut, spiky
    const hatMap = [2, 1, 3, 9, 36, 10];                     // backwards cap, ball cap, beanie, headband, cowboy hat, bandana (durag)
    const n = { v: 2, skin: [0, 2, 3, 5, 6, 7][o.skin | 0] ?? 1, face: [0, 3, 4, 11, 1, 6][(o.eyes | 0) % 6], hair: top < 9 ? hairMap[top] : 29,
      hat: top >= 9 ? hatMap[top - 9] || 0 : 0, beard: [0, 1, 3, 4, 5, 6][o.beard | 0] || 0, extra: 0, glasses: [0, 4, 3, 2, 5][o.glasses | 0] || 0,
      outfit: [0, 0, 0, 0, 2, 12, 8, 16][o.outfit | 0] || 0, shoes: 0, col: [9, 16, 12, 21, 0, 0, 0, 0][o.outfit | 0] || 0 };
    if (n.hat) n.hair = 29;
    return n;
  }
  window.BHGAV = { load, ready, render, opts, seeded, randomLook, fromOld, COLORS, TEAM_COL, CATS, DEFAULT, MOOD };
})();
