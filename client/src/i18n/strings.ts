/**
 * CapitalLoop — Lightweight EN/HI localization.
 *
 * No heavy i18n library — just a simple string map with a runtime language
 * toggle persisted to localStorage. Covers hero text, nav labels, section
 * titles, and common UI strings used on the homepage and game screens.
 *
 * Existing English-only strings throughout the codebase continue to work;
 * this module is opt-in for components that want bilingual labels.
 */

export type Language = 'EN' | 'HI';

const STORAGE_KEY = 'capitalloop-lang';

export function getStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'EN';
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'HI' ? 'HI' : 'EN';
  } catch {
    return 'EN';
  }
}

export function storeLanguage(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

type StringKey =
  | 'nav_howToPlay'
  | 'nav_features'
  | 'nav_leaderboard'
  | 'nav_about'
  | 'nav_login'
  | 'nav_playNow'
  | 'hero_eyebrow'
  | 'hero_title'
  | 'hero_subtitle'
  | 'hero_createRoom'
  | 'hero_joinCode'
  | 'hero_playOnline'
  | 'hero_guestNote'
  | 'section_howToPlay_title'
  | 'section_howToPlay_sub'
  | 'step1_title'
  | 'step1_desc'
  | 'step2_title'
  | 'step2_desc'
  | 'step3_title'
  | 'step3_desc'
  | 'step4_title'
  | 'step4_desc'
  | 'section_features_title'
  | 'section_features_sub'
  | 'feat_multiplayer_title'
  | 'feat_multiplayer_desc'
  | 'feat_trading_title'
  | 'feat_trading_desc'
  | 'feat_build_title'
  | 'feat_build_desc'
  | 'feat_leaderboard_title'
  | 'feat_leaderboard_desc'
  | 'feat_lang_title'
  | 'feat_lang_desc'
  | 'section_leaderboard_title'
  | 'section_about_title'
  | 'section_about_desc'
  | 'mode_friends'
  | 'mode_quickMatch'
  | 'mode_bots'
  | 'mode_team'
  | 'cta_createRoom'
  | 'cta_joinRoom'
  | 'label_nickname'
  | 'label_roomCode'
  | 'label_board'
  | 'label_maxPlayers'
  | 'label_timer'
  | 'btn_startGame'
  | 'btn_ready'
  | 'btn_leave'
  | 'action_rollDice'
  | 'action_buyProperty'
  | 'action_buildHouse'
  | 'action_trade'
  | 'action_mortgage'
  | 'action_endTurn'
  | 'players_title'
  | 'chat_title'
  | 'log_title';

type StringMap = Record<StringKey, string>;

const EN: StringMap = {
  nav_howToPlay: 'How to Play',
  nav_features: 'Features',
  nav_leaderboard: 'Leaderboard',
  nav_about: 'About',
  nav_login: 'Login',
  nav_playNow: 'Play Now',
  hero_eyebrow: 'CAPITALLOOP',
  hero_title: 'The Ultimate Multiplayer Property-Trading Arena',
  hero_subtitle: 'Roll, trade, invest, and conquer the global board in a premium, real-time multiplayer experience.',
  hero_createRoom: 'Create Room',
  hero_joinCode: 'Join with Code',
  hero_playOnline: 'PLAY ONLINE',
  hero_guestNote: 'No sign-up required to play with friends — just pick a nickname & go.',
  section_howToPlay_title: 'How to Play',
  section_howToPlay_sub: 'Four simple steps to your first CapitalLoop victory.',
  step1_title: 'Create or Join',
  step1_desc: 'Create a private room for friends, or join with a 5-character room code.',
  step2_title: 'Pick Your Token',
  step2_desc: 'Choose from 10 emoji tokens and your player color. It syncs instantly.',
  step3_title: 'Roll & Move',
  step3_desc: 'Roll the golden dice, move around the board, land on properties to buy or pay rent.',
  step4_title: 'Build & Conquer',
  step4_desc: 'Buy houses, hotels, mortgage, trade — bankrupt your opponents to win.',
  section_features_title: 'Premium Features',
  section_features_sub: 'Everything you need for a polished, competitive board game experience.',
  feat_multiplayer_title: 'Real-Time Multiplayer',
  feat_multiplayer_desc: 'Server-authoritative, lag-free gameplay with up to 6 players via WebSocket.',
  feat_trading_title: 'Player Trading',
  feat_trading_desc: 'Propose, counter, and accept trades with cash, properties, and jail cards.',
  feat_build_title: 'Build & Mortgage',
  feat_build_desc: 'Buy houses and hotels, mortgage properties for cash, unmortgage to resume rent.',
  feat_leaderboard_title: 'Live Leaderboard',
  feat_leaderboard_desc: 'Compete for top rankings by wins, XP level, and net worth.',
  feat_lang_title: 'EN / हिंदी',
  feat_lang_desc: 'Toggle between English and Hindi interfaces instantly.',
  section_leaderboard_title: 'Top Players',
  section_about_title: 'About CapitalLoop',
  section_about_desc: 'CapitalLoop is a premium, modern take on the classic property-trading board game — built for smooth online multiplayer with three unique boards, fair cryptographic dice, and beautiful light/dark themes.',
  mode_friends: 'Friends (Private Room)',
  mode_quickMatch: 'Quick Match',
  mode_bots: 'Play vs AI Bots',
  mode_team: 'Team Mode',
  cta_createRoom: 'Create Room',
  cta_joinRoom: 'Join Room',
  label_nickname: 'Your Nickname',
  label_roomCode: 'Room Code',
  label_board: 'Game Board',
  label_maxPlayers: 'Max Players',
  label_timer: 'Turn Timer',
  btn_startGame: 'Start Game',
  btn_ready: 'Click Ready',
  btn_leave: 'Leave',
  action_rollDice: 'Roll Dice',
  action_buyProperty: 'Buy Property',
  action_buildHouse: 'Build House',
  action_trade: 'Trade',
  action_mortgage: 'Mortgage',
  action_endTurn: 'End Turn',
  players_title: 'Players',
  chat_title: 'Chat',
  log_title: 'Live Activity',
};

const HI: StringMap = {
  nav_howToPlay: 'कैसे खेलें',
  nav_features: 'फीचर्स',
  nav_leaderboard: 'लीडरबोर्ड',
  nav_about: 'परिचय',
  nav_login: 'लॉगिन',
  nav_playNow: 'अभी खेलें',
  hero_eyebrow: 'कैपिटल लूप',
  hero_title: 'अंतिम मल्टीप्लेयर प्रॉपर्टी-ट्रेडिंग अखाड़ा',
  hero_subtitle: 'रोल करें, ट्रेड करें, निवेश करें, और एक प्रीमियम, रियल-टाइम मल्टीप्लेयर अनुभव में वैश्विक बोर्ड पर विजय प्राप्त करें।',
  hero_createRoom: 'रूम बनाएं',
  hero_joinCode: 'कोड से जुड़ें',
  hero_playOnline: 'ऑनलाइन खेलें',
  hero_guestNote: 'दोस्तों के साथ खेलने के लिए साइन-अप की आवश्यकता नहीं — बस एक नाम चुनें और शुरू करें।',
  section_howToPlay_title: 'कैसे खेलें',
  section_howToPlay_sub: 'अपनी पहली कैपिटल लूप जीत के लिए चार सरल चरण।',
  step1_title: 'बनाएं या जुड़ें',
  step1_desc: 'दोस्तों के लिए प्राइवेट रूम बनाएं, या 5-अक्षरों के रूम कोड से जुड़ें।',
  step2_title: 'टोकन चुनें',
  step2_desc: '10 इमोजी टोकन और अपना प्लेयर कलर चुनें। यह तुरंत सिंक हो जाता है।',
  step3_title: 'रोल और मूव',
  step3_desc: 'गोल्डन डाइस रोल करें, बोर्ड पर मूव करें, प्रॉपर्टी खरीदने या किराया देने के लिए।',
  step4_title: 'बिल्ड और जीतें',
  step4_desc: 'हाउस, होटल खरीदें, मॉर्गेज करें, ट्रेड करें — अपने विरोधियों को दिवालिया बनाकर जीतें।',
  section_features_title: 'प्रीमियम फीचर्स',
  section_features_sub: 'पॉलिश्ड, प्रतिस्पर्धी बोर्ड गेम अनुभव के लिए सब कुछ।',
  feat_multiplayer_title: 'रियल-टाइम मल्टीप्लेयर',
  feat_multiplayer_desc: 'WebSocket के माध्यम से 6 खिलाड़ियों तक सर्वर-ऑथेंटिकेटेड, लैग-फ्री गेमप्ले।',
  feat_trading_title: 'प्लेयर ट्रेडिंग',
  feat_trading_desc: 'कैश, प्रॉपर्टी और जेल कार्ड के साथ ट्रेड प्रस्तावित, काउंटर और स्वीकार करें।',
  feat_build_title: 'बिल्ड और मॉर्गेज',
  feat_build_desc: 'हाउस और होटल खरीदें, कैश के लिए प्रॉपर्टी मॉर्गेज करें, किराया फिर से शुरू करने के लिए अनमॉर्गेज करें।',
  feat_leaderboard_title: 'लाइव लीडरबोर्ड',
  feat_leaderboard_desc: 'जीत, XP लेवल और नेट वर्थ के आधार पर शीर्ष रैंकिंग के लिए प्रतिस्पर्धा करें।',
  feat_lang_title: 'EN / हिंदी',
  feat_lang_desc: 'अंग्रेजी और हिंदी इंटरफेस के बीच तुरंत टॉगल करें।',
  section_leaderboard_title: 'टॉप प्लेयर्स',
  section_about_title: 'कैपिटल लूप के बारे में',
  section_about_desc: 'कैपिटल लूप क्लासिक प्रॉपर्टी-ट्रेडिंग बोर्ड गेम का एक प्रीमियम, आधुनिक संस्करण है — तीन अनूठे बोर्ड, उचित क्रिप्टोग्राफिक डाइस और सुंदर लाइट/डार्क थीम के साथ स्मूद ऑनलाइन मल्टीप्लेयर के लिए बनाया गया।',
  mode_friends: 'दोस्त (प्राइवेट रूम)',
  mode_quickMatch: 'क्विक मैच',
  mode_bots: 'AI बॉट्स से खेलें',
  mode_team: 'टीम मोड',
  cta_createRoom: 'रूम बनाएं',
  cta_joinRoom: 'रूम जुड़ें',
  label_nickname: 'आपका नाम',
  label_roomCode: 'रूम कोड',
  label_board: 'गेम बोर्ड',
  label_maxPlayers: 'अधिकतम खिलाड़ी',
  label_timer: 'टर्न टाइमर',
  btn_startGame: 'गेम शुरू करें',
  btn_ready: 'रेडी करें',
  btn_leave: 'छोड़ें',
  action_rollDice: 'डाइस रोल करें',
  action_buyProperty: 'प्रॉपर्टी खरीदें',
  action_buildHouse: 'हाउस बनाएं',
  action_trade: 'ट्रेड',
  action_mortgage: 'मॉर्गेज',
  action_endTurn: 'टर्न समाप्त',
  players_title: 'खिलाड़ी',
  chat_title: 'चैट',
  log_title: 'लाइव गतिविधि',
};

const MAPS: Record<Language, StringMap> = { EN, HI };

export function t(key: StringKey, lang: Language = 'EN'): string {
  return MAPS[lang]?.[key] ?? EN[key] ?? key;
}

export function useLanguage(): [Language, (lang: Language) => void] {
  // Simple getter/setter — components re-read on render.
  // For React reactivity, the caller should hold lang in useState.
  const lang = getStoredLanguage();
  const setLang = (next: Language) => {
    storeLanguage(next);
    // Force a re-render of the whole app by dispatching a storage event.
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('capitalloop-lang-change'));
    }
  };
  return [lang, setLang];
}
