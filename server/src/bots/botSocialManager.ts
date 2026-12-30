import {
  getColorGroupTiles,
  getTileById,
  type ChatChannel,
  type ChatMessage,
  type ClientToServerEvents,
  type GameDomainEvent,
  type GameState,
  type ReactionKind,
  type ServerToClientEvents,
} from '@capitalloop/shared';
import type { Server } from 'socket.io';
import type { RoomManager } from '../rooms/roomManager';
import type { ServerRoomRecord } from '../rooms/roomTypes';

type ReactionPresetId =
  | 'e_laugh'
  | 'e_money'
  | 'e_cry'
  | 'e_fire'
  | 'e_devil'
  | 'e_clap'
  | 'e_shock'
  | 'e_deal'
  | 'q_payup'
  | 'q_nicedeal'
  | 'q_unlucky'
  | 'q_nomercy'
  | 'q_hurry'
  | 'q_lucky'
  | 'q_wait'
  | 'q_gg';

const PRESET_KINDS: Record<ReactionPresetId, ReactionKind> = {
  e_laugh: 'EMOJI',
  e_money: 'EMOJI',
  e_cry: 'EMOJI',
  e_fire: 'EMOJI',
  e_devil: 'EMOJI',
  e_clap: 'EMOJI',
  e_shock: 'EMOJI',
  e_deal: 'EMOJI',
  q_payup: 'QUICK_TEXT',
  q_nicedeal: 'QUICK_TEXT',
  q_unlucky: 'QUICK_TEXT',
  q_nomercy: 'QUICK_TEXT',
  q_hurry: 'QUICK_TEXT',
  q_lucky: 'QUICK_TEXT',
  q_wait: 'QUICK_TEXT',
  q_gg: 'QUICK_TEXT',
};

const BOT_REACTION_COOLDOWN_MS = 6_000;
const BOT_PROACTIVE_CHAT_COOLDOWN_MS = 22_000;
const ROOM_PROACTIVE_CHAT_COOLDOWN_MS = 12_000;
const ROOM_REPLY_COOLDOWN_MS = 3_500;
const BOT_REPLY_COOLDOWN_MS = 7_000;

/** Devanagari Unicode block (Hindi script). */
const DEVANAGARI_RE = /[\u0900-\u097F]/;

/** Unambiguous Romanized Hindi / Hinglish words — even 1 match signals Hinglish. */
const HINGLISH_STRONG_RE =
  /\b(bhai|bhaii|bhaiya|yaar|yaarr|arre|arey|oye|namaste|kaise|kaisa|kaisi|kya|kyun|kyu|kahan|kitna|kitne|nahi|nhi|haan|theek|thik|accha|achha|acha|badiya|badhiya|mast|bekar|bekaar|bahut|bohot|boht|thoda|thodi|zyada|jyada|paisa|paise|chahiye|karo|kro|karde|krde|kardo|karna|krna|dede|dedo|lelo|chalo|ruko|dekho|batao|bhejo|jaldi|dost|mera|meri|mere|tera|teri|tere|tum|tumhara|aap|aapka|apna|apne|mujhe|tujhe|kismat|loot|lut|gaya|gya|gayi|gyi|gaye|hoga|hogi|chhod|chodo|bawaal|gazab|khatarnak|shukriya|dhanyawad|sahi|galat|pagal|maza|mazaa|khel|khelo|jeeta|jeetna|haar|haara|bhej|bech|khareed|kharid|bakwas|kamaal|zabardast|khatam|bacha|bache|fasa|phas|raha|rahi|rahe|mehenga|gareeb|haal|karoge|doge|loge|dega|lega|banao|bana|abhi|samajh|lagta|lagti|matlab|suno|bolo|insaan|asli)\b/i;

/** Contextual Hinglish tokens — 2+ matches indicate Hinglish without colliding with English. */
const HINGLISH_CONTEXT_RE =
  /\b(hai|hain|tha|thi|toh|bhi|mein|hum|woh|yeh|sab|kuch|fir|phir|bas|mat|chal|bol|de|le|na|se|pe|ko|ka|ki|ke|ek|kam|dil|tu|wo|ye)\b/gi;

export function isHinglishMessage(text: string): boolean {
  const cleaned = text.trim();
  if (!cleaned) return false;
  if (DEVANAGARI_RE.test(cleaned)) return true;
  if (HINGLISH_STRONG_RE.test(cleaned)) return true;
  const contextMatches = cleaned.match(HINGLISH_CONTEXT_RE);
  return Boolean(contextMatches && contextMatches.length >= 2);
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

function randomMs(minMs: number, maxMs: number): number {
  return Math.floor(minMs + Math.random() * (maxMs - minMs + 1));
}

function chance(probability: number): boolean {
  return Math.random() < probability;
}

function ownsFullColorSet(state: GameState, playerId: string, tileId: number): boolean {
  const tile = getTileById(state.settings.mapId, tileId);
  if (tile.type !== 'STREET') return false;
  const groupTiles = getColorGroupTiles(state.settings.mapId, tile.colorGroup);
  return (
    groupTiles.length > 0 &&
    groupTiles.every((t) => state.properties[t.id]?.ownerId === playerId)
  );
}

interface ChatReplyChoice {
  text: string;
  reaction?: ReactionPresetId;
}

function buildHumanChatReply(text: string, useHinglish: boolean): ChatReplyChoice {
  const lower = text.toLowerCase();

  // 1. Bot / AI accusation
  if (/\b(bot|ai|fake|robot|real|insaan|asli)\b/i.test(lower)) {
    return useHinglish
      ? {
          text: pickRandom([
            'Haha nahi bhai, bas game pe focus hai!',
            'Arre yaar, pehle dhang se khel lo!',
            'Bot nahi bhai, bas strategy tight hai.',
            'Haha dekhte jao, abhi toh asli game shuru hua hai!',
          ]),
          reaction: 'e_laugh',
        }
      : {
          text: pickRandom([
            'Haha nope, just locked in on winning!',
            'Just playing smart — watch the board!',
            'Wait till I finish my color set.',
            'No bots here, just pure strategy!',
          ]),
          reaction: 'e_laugh',
        };
  }

  // 2. Greeting
  if (
    /\b(hi|hello|hey|yo|sup|helo|hlo|gm|good morning|good evening|namaste|kaise ho|kya haal)\b/i.test(
      lower,
    )
  ) {
    return useHinglish
      ? {
          text: pickRandom([
            'Hey bhai! Chalo badhiya match khelte hain.',
            'Arre hello! Sab badhiya, tum sunao?',
            'Hi yaar, good luck! Game shuru karte hain.',
            'Namaste bhai, all set!',
          ]),
          reaction: 'e_clap',
        }
      : {
          text: pickRandom([
            'Hey! Ready to roll?',
            'Yo, good luck everyone!',
            "Hi! Let's have a great match.",
            "Hey there, let's play!",
          ]),
          reaction: 'e_clap',
        };
  }

  // 3. Trade / Deal negotiation
  if (
    /\b(trade|deal|swap|offer|counter|property|cash|price|paisa|paise|bech|dede|dedo|lelo|bhej|khareed|kharid)\b/i.test(
      lower,
    )
  ) {
    return useHinglish
      ? {
          text: pickRandom([
            'Offer bhejo bhai, sahi laga toh done kar dunga.',
            'Sahi price do yaar, phir deal pakki!',
            'Trade bhej ke dekho, fair hui toh accept kar lunga.',
            'Thoda cash badhao bhai, phir baat banegi!',
          ]),
          reaction: 'e_deal',
        }
      : {
          text: pickRandom([
            "Send an offer and I'll check it out.",
            'Depends on the price — send the trade!',
            'Make it fair and we have a deal.',
            "Let's see your offer first.",
          ]),
          reaction: 'e_deal',
        };
  }

  // 4. Rent / Money pain / Bankruptcy
  if (
    /\b(rent|broke|bankrupt|expensive|brutal|ouch|rip|tax|loot|lut|gareeb|mehenga|khatam)\b/i.test(
      lower,
    )
  ) {
    return useHinglish
      ? {
          text: pickRandom([
            'Haha rent toh dena padega bhai!',
            'Arre bhai bahut mehenga pad gaya ye toh!',
            'Koi baat nahi yaar, agle round mein vasool lena!',
            'Aaj toh board pe poori loot machi hui hai!',
          ]),
          reaction: 'e_money',
        }
      : {
          text: pickRandom([
            'Rent hits hard on this board!',
            'Haha gotta pay to stay!',
            'No mercy on the board!',
            'Brutal landing right there.',
          ]),
          reaction: 'e_money',
        };
  }

  // 5. Luck / Dice / Jail
  if (
    /\b(lucky|unlucky|luck|dice|jail|prison|double|doubles|rigged|kismat|fasa|phas)\b/i.test(lower)
  ) {
    return useHinglish
      ? {
          text: pickRandom([
            'Kismat ka khel hai bhai, dice kisi ki nahi sunte!',
            'Haha dice aaj full mood mein hain!',
            'Jail mein thoda aaram karo yaar.',
            'Arre badiya luck chal raha hai aaj!',
          ]),
          reaction: 'q_lucky',
        }
      : {
          text: pickRandom([
            'Dice are wild today!',
            'Sometimes the dice just have their own plans.',
            'Jail is actually safe late game though haha.',
            'Crazy luck on that roll!',
          ]),
          reaction: 'q_lucky',
        };
  }

  // 6. Hurry / Wait
  if (/\b(hurry|fast|slow|wait|jaldi|ruko|ruk|der)\b/i.test(lower)) {
    return useHinglish
      ? {
          text: pickRandom([
            'Bas 1 second bhai, soch raha tha!',
            'Haan haan, jaldi kar raha hoon yaar.',
            'Ruko bhai, thoda dimaag laga raha hoon!',
          ]),
          reaction: 'q_wait',
        }
      : {
          text: pickRandom([
            'On it, rolling now!',
            'Give me a sec, thinking this move through.',
            'Speeding it up!',
          ]),
          reaction: 'q_wait',
        };
  }

  // 7. GG / Compliment / Fun
  if (
    /\b(gg|wp|well played|nice|good game|fun|pro|op|maza|mazaa|mast|badiya|badhiya|jeeta|haar)\b/i.test(
      lower,
    )
  ) {
    return useHinglish
      ? {
          text: pickRandom([
            'GG bhai, full maza aa raha hai!',
            'Shukriya yaar, tum bhi mast khel rahe ho!',
            'Badiya move tha bhai!',
            'Match toh kaafi interesting ho gaya hai!',
          ]),
          reaction: 'e_fire',
        }
      : {
          text: pickRandom([
            'GG! This is a fun match.',
            'Nice play!',
            'This match is getting intense!',
            'Appreciate it, good game so far!',
          ]),
          reaction: 'e_fire',
        };
  }

  // 8. Laughter
  if (/\b(haha|hehe|lol|lmao|rofl)\b|😂|🤣/i.test(lower)) {
    return useHinglish
      ? {
          text: pickRandom([
            'Haha sach mein yaar!',
            'Full comedy chal rahi hai board pe!',
            'Haha maza aa gaya!',
          ]),
          reaction: 'e_laugh',
        }
      : {
          text: pickRandom([
            'Haha right?!',
            'This board is pure chaos.',
            'Gotta love this game!',
          ]),
          reaction: 'e_laugh',
        };
  }

  // 9. General fallback
  return useHinglish
    ? {
        text: pickRandom([
          'Sahi baat hai bhai, dekhte hain aage kya hota hai.',
          'Haha chalo game pe dhyan dete hain!',
          'Theek hai yaar, next roll dekhte hain.',
          'Bilkul bhai, match abhi baaki hai!',
        ]),
      }
    : {
        text: pickRandom([
          "Let's see how the next few rolls go.",
          "Interesting — let's keep playing!",
          'Keeping my eyes on the board.',
          'Fair enough, anything can happen next turn!',
        ]),
      };
}

/**
 * Gives all AI bots (both Play Online human-like bots and Private Room bots)
 * situational emoji/quick-text reactions and natural chat behavior.
 * - Default language: English
 * - Automatic Hinglish reply whenever a human player chats in Hinglish/Hindi
 */
export class BotSocialManager {
  private readonly roomTimers = new Map<string, Set<NodeJS.Timeout>>();
  private readonly lastReactionByBot = new Map<string, number>();
  private readonly lastProactiveChatByBot = new Map<string, number>();
  private readonly lastProactiveChatByRoom = new Map<string, number>();
  private readonly lastReplyByBot = new Map<string, number>();
  private readonly lastReplyByRoom = new Map<string, number>();
  private readonly lastReplierByRoom = new Map<string, string>();

  constructor(
    private readonly io: Server<ClientToServerEvents, ServerToClientEvents>,
    private readonly roomManager: RoomManager,
  ) {}

  onMatchStarted(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const bots = record.players.filter((p) => p.isBot);
    if (bots.length === 0) return;

    if (chance(0.55)) {
      const bot = pickRandom(bots);
      const line = pickRandom([
        'GLHF everyone!',
        "Let's have a good match!",
        'Good luck all, ready to roll!',
        'May the best trader win!',
      ]);
      this.scheduleTask(code, randomMs(1800, 3800), () => {
        this.emitBotChat(code, bot.id, line, 'ALL', /*forceBypassRoomCooldown*/ true);
      });
    }
  }

  onGameEvents(roomCode: string, state: GameState, events: GameDomainEvent[]): void {
    if (events.length === 0) return;
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const activeBots = Object.values(state.players).filter((p) => p.isBot && !p.isBankrupt);
    const allBots = Object.values(state.players).filter((p) => p.isBot);
    if (allBots.length === 0) return;

    let reactionsQueued = 0;
    let chatsQueued = 0;

    const queueReaction = (botId: string, presetId: ReactionPresetId, minDelay = 800, maxDelay = 2000) => {
      if (reactionsQueued >= 2) return;
      reactionsQueued += 1;
      this.scheduleTask(code, randomMs(minDelay, maxDelay), () => {
        this.emitBotReaction(code, botId, presetId);
      });
    };

    const queueProactiveChat = (
      botId: string,
      text: string,
      minDelay = 1100,
      maxDelay = 2600,
      allowShortCooldown = false,
    ) => {
      if (chatsQueued >= 1) return;
      chatsQueued += 1;
      this.scheduleTask(code, randomMs(minDelay, maxDelay), () => {
        this.emitBotChat(code, botId, text, 'ALL', allowShortCooldown);
      });
    };

    const pickBystanderBot = (excludeIds: string[]) => {
      const pool = activeBots.filter((b) => !excludeIds.includes(b.id));
      return pool.length > 0 ? pickRandom(pool) : null;
    };

    for (const ev of events) {
      switch (ev.type) {
        case 'RENT_PAID': {
          const payer = state.players[ev.fromPlayerId];
          const receiver = state.players[ev.toPlayerId];

          if (receiver?.isBot && !receiver.isBankrupt) {
            if (ev.amount >= 120 && chance(0.75)) {
              queueReaction(receiver.id, pickRandom(['e_money', 'e_devil', 'q_payup', 'q_nomercy']));
              if (chance(0.32)) {
                queueProactiveChat(
                  receiver.id,
                  pickRandom([
                    'Thanks for the rent!',
                    'That property is finally paying off!',
                    'Cash flow looking nice!',
                    'Appreciate the visit!',
                  ]),
                );
              }
            } else if (ev.amount >= 40 && chance(0.32)) {
              queueReaction(receiver.id, pickRandom(['e_money', 'e_laugh']));
            }
          }

          if (payer?.isBot && !payer.isBankrupt) {
            if (ev.amount >= 120 && chance(0.75)) {
              queueReaction(payer.id, pickRandom(['e_cry', 'e_shock', 'q_unlucky']));
              if (chance(0.32)) {
                queueProactiveChat(
                  payer.id,
                  pickRandom([
                    'Ouch, brutal rent!',
                    'That really hurt my cash...',
                    'Remind me not to land there again!',
                    'Of course I land right on that tile.',
                  ]),
                );
              }
            } else if (ev.amount >= 40 && chance(0.28)) {
              queueReaction(payer.id, pickRandom(['e_cry', 'q_unlucky']));
            }
          }

          if (ev.amount >= 250 && chance(0.35)) {
            const bystander = pickBystanderBot([ev.fromPlayerId, ev.toPlayerId]);
            if (bystander) {
              queueReaction(bystander.id, pickRandom(['e_shock', 'e_laugh']), 1200, 2500);
            }
          }
          break;
        }

        case 'TRADE_UPDATED': {
          const trade = state.trades.find((t) => t.id === ev.tradeId);
          if (!trade) break;

          const proposer = state.players[trade.proposerId];
          const recipient = state.players[trade.recipientId];

          if (ev.status === 'COUNTERED' && recipient?.isBot && !recipient.isBankrupt) {
            if (chance(0.7)) {
              queueReaction(recipient.id, pickRandom(['e_deal', 'q_wait']), 500, 1300);
            }
            if (chance(0.55)) {
              queueProactiveChat(
                recipient.id,
                pickRandom([
                  'How about this counteroffer instead?',
                  'Close! Tweaked the terms a bit.',
                  'Meet me halfway on this deal?',
                  'Adjusted the offer — what do you think?',
                ]),
                800,
                1800,
                /*allowShortCooldown*/ true,
              );
            }
          } else if (ev.status === 'ACCEPTED') {
            const botActor =
              recipient?.isBot && !recipient.isBankrupt
                ? recipient
                : proposer?.isBot && !proposer.isBankrupt
                  ? proposer
                  : null;
            if (botActor) {
              if (chance(0.72)) {
                queueReaction(botActor.id, pickRandom(['e_deal', 'q_nicedeal', 'e_clap']));
              }
              if (chance(0.32)) {
                queueProactiveChat(
                  botActor.id,
                  pickRandom([
                    'Pleasure doing business!',
                    'Solid deal, thanks!',
                    "Deal! Let's see how this plays out.",
                  ]),
                );
              }
            }
          } else if (ev.status === 'REJECTED') {
            if (recipient?.isBot && !recipient.isBankrupt) {
              if (chance(0.42)) {
                queueReaction(recipient.id, pickRandom(['e_laugh', 'q_nomercy']));
              }
              if (chance(0.24)) {
                queueProactiveChat(
                  recipient.id,
                  pickRandom([
                    'Too steep for me right now.',
                    'Gonna have to pass on that one.',
                    'Not quite worth it for me, sorry!',
                  ]),
                );
              }
            } else if (proposer?.isBot && !proposer.isBankrupt && chance(0.45)) {
              queueReaction(proposer.id, pickRandom(['e_cry', 'q_unlucky']));
            }
          }
          break;
        }

        case 'PROPERTY_BOUGHT': {
          const buyer = state.players[ev.playerId];
          const completedSet = ownsFullColorSet(state, ev.playerId, ev.tileId);

          if (completedSet) {
            if (buyer?.isBot && !buyer.isBankrupt) {
              if (chance(0.85)) {
                queueReaction(buyer.id, pickRandom(['e_fire', 'e_devil', 'e_money']));
              }
              if (chance(0.42)) {
                queueProactiveChat(
                  buyer.id,
                  pickRandom([
                    'Full color set locked in!',
                    'Time to start building!',
                    'That set is mine now.',
                  ]),
                );
              }
            } else {
              const bystander = pickBystanderBot([ev.playerId]);
              if (bystander && chance(0.48)) {
                queueReaction(bystander.id, pickRandom(['e_shock', 'q_unlucky']), 1000, 2200);
                if (chance(0.22)) {
                  queueProactiveChat(
                    bystander.id,
                    pickRandom([
                      'Uh oh, full color set completed...',
                      'Gotta watch out for that color group now!',
                    ]),
                  );
                }
              }
            }
          } else if (buyer?.isBot && !buyer.isBankrupt && chance(0.14)) {
            queueReaction(buyer.id, pickRandom(['e_clap', 'e_money']));
          }
          break;
        }

        case 'BUILDING_CHANGED': {
          if (ev.delta <= 0) break;
          const builder = state.players[ev.playerId];
          if (ev.houses >= 5) {
            if (builder?.isBot && !builder.isBankrupt) {
              if (chance(0.82)) {
                queueReaction(builder.id, pickRandom(['e_devil', 'e_fire', 'q_nomercy']));
              }
              if (chance(0.4)) {
                queueProactiveChat(
                  builder.id,
                  pickRandom([
                    'Hotel is up! Good luck passing by.',
                    'Grand opening! Rent just went sky high.',
                  ]),
                );
              }
            } else {
              const bystander = pickBystanderBot([ev.playerId]);
              if (bystander && chance(0.45)) {
                queueReaction(bystander.id, 'e_shock', 1000, 2200);
              }
            }
          } else if (builder?.isBot && !builder.isBankrupt && chance(0.18)) {
            queueReaction(builder.id, pickRandom(['e_fire', 'e_money']));
          }
          break;
        }

        case 'SENT_TO_JAIL': {
          const jailed = state.players[ev.playerId];
          if (jailed?.isBot && !jailed.isBankrupt) {
            if (chance(0.65)) {
              queueReaction(jailed.id, pickRandom(['e_cry', 'q_unlucky']));
            }
            if (chance(0.24)) {
              queueProactiveChat(
                jailed.id,
                pickRandom([
                  'Straight to prison... great.',
                  "Guess I'm taking a break in jail.",
                ]),
              );
            }
          } else {
            const bystander = pickBystanderBot([ev.playerId]);
            if (bystander && chance(0.38)) {
              queueReaction(bystander.id, pickRandom(['e_laugh', 'q_unlucky']), 1000, 2200);
            }
          }
          break;
        }

        case 'AUCTION_ENDED': {
          if (!ev.winnerId) break;
          const winner = state.players[ev.winnerId];
          if (winner?.isBot && !winner.isBankrupt) {
            if (chance(0.65)) {
              queueReaction(winner.id, pickRandom(['e_clap', 'e_money', 'e_fire']));
            }
            if (chance(0.25)) {
              queueProactiveChat(
                winner.id,
                pickRandom(['Snagged it at auction!', 'Worth every dollar!']),
              );
            }
          } else if (ev.amount >= 200) {
            const bystander = pickBystanderBot([ev.winnerId]);
            if (bystander && chance(0.3)) {
              queueReaction(bystander.id, pickRandom(['e_shock', 'e_clap']));
            }
          }
          break;
        }

        case 'VACATION_POT_WON': {
          if (ev.amount < 100) break;
          const winner = state.players[ev.playerId];
          if (winner?.isBot && !winner.isBankrupt) {
            if (chance(0.8)) {
              queueReaction(winner.id, pickRandom(['e_money', 'q_lucky']));
            }
            if (chance(0.45)) {
              queueProactiveChat(
                winner.id,
                pickRandom(['Jackpot! Just what I needed.', 'Free cash! Love landing here.']),
              );
            }
          } else {
            const bystander = pickBystanderBot([ev.playerId]);
            if (bystander && chance(0.35)) {
              queueReaction(bystander.id, pickRandom(['q_lucky', 'e_shock']));
            }
          }
          break;
        }

        case 'LOAN_BUYOUT': {
          const buyer = state.players[ev.buyerId];
          const debtor = state.players[ev.debtorId];
          if (buyer?.isBot && !buyer.isBankrupt) {
            queueReaction(buyer.id, pickRandom(['e_devil', 'q_nomercy']));
            if (chance(0.55)) {
              queueProactiveChat(buyer.id, 'Thanks for the collateral!');
            }
          } else if (debtor?.isBot && !debtor.isBankrupt) {
            queueReaction(debtor.id, pickRandom(['e_shock', 'e_cry']));
          }
          break;
        }

        case 'LOAN_DEFAULTED': {
          const debtor = state.players[ev.playerId];
          if (debtor?.isBot && !debtor.isBankrupt && chance(0.65)) {
            queueReaction(debtor.id, pickRandom(['e_cry', 'e_shock']));
          }
          break;
        }

        case 'PLAYER_BANKRUPT': {
          const loser = state.players[ev.playerId];
          const creditor = ev.creditorId ? state.players[ev.creditorId] : undefined;
          if (loser?.isBot) {
            queueReaction(loser.id, pickRandom(['q_gg', 'e_cry']), 600, 1500);
            if (chance(0.55)) {
              queueProactiveChat(
                loser.id,
                pickRandom(["GG everyone, I'm out!", 'Bankrupt... well played!']),
                900,
                2000,
                /*allowShortCooldown*/ true,
              );
            }
          } else if (creditor?.isBot && !creditor.isBankrupt && chance(0.65)) {
            queueReaction(creditor.id, pickRandom(['e_fire', 'q_gg']));
          }
          break;
        }

        case 'GAME_FINISHED': {
          const winner = state.players[ev.winnerId];
          if (winner?.isBot) {
            queueReaction(winner.id, pickRandom(['q_gg', 'e_fire', 'e_clap']), 700, 1600);
            if (chance(0.8)) {
              queueProactiveChat(
                winner.id,
                pickRandom(['GG everyone! Great match!', 'What a game! GG!']),
                1000,
                2200,
                /*allowShortCooldown*/ true,
              );
            }
          } else {
            const otherBot = pickRandom(allBots);
            queueReaction(otherBot.id, pickRandom(['q_gg', 'e_clap']), 900, 2000);
            if (chance(0.55)) {
              queueProactiveChat(
                otherBot.id,
                pickRandom(['GG! Well played!', 'Nice win, GG!']),
                1200,
                2400,
                /*allowShortCooldown*/ true,
              );
            }
          }
          break;
        }

        case 'DICE_ROLLED': {
          const roller = state.players[ev.playerId];
          if (roller?.isBot && !roller.isBankrupt && ev.roll.isDoubles && chance(0.18)) {
            queueReaction(roller.id, pickRandom(['e_fire', 'q_lucky']));
          }
          break;
        }

        default:
          break;
      }
    }
  }

  /**
   * Called whenever a human player sends a message in the chat room.
   * Replies in English by default, or in Hinglish when the human writes in Hinglish/Hindi.
   */
  onHumanChatMessage(roomCode: string, message: ChatMessage): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const senderSeat = record.players.find((p) => p.id === message.senderId);
    if (!senderSeat || senderSeat.isBot || message.isSystem) return;

    const candidateBots = this.getEligibleChatBots(record, message);
    if (candidateBots.length === 0) return;

    const now = Date.now();
    const lastRoomReply = this.lastReplyByRoom.get(code) ?? 0;
    if (now - lastRoomReply < ROOM_REPLY_COOLDOWN_MS) return;

    const lowerText = message.text.toLowerCase();
    const mentionedBot = candidateBots.find((b) =>
      lowerText.includes(b.nickname.toLowerCase()),
    );

    const hinglish = isHinglishMessage(message.text);
    const isDirectPrompt =
      Boolean(mentionedBot) ||
      hinglish ||
      message.text.includes('?') ||
      /\b(hi|hello|hey|yo|trade|deal|gg|bot|hurry|wait|namaste)\b/i.test(lowerText);

    const replyProbability = mentionedBot ? 0.95 : isDirectPrompt ? 0.85 : 0.6;
    if (!chance(replyProbability)) return;

    const lastReplierId = this.lastReplierByRoom.get(code);
    const freshBots = candidateBots.filter((b) => {
      const last = this.lastReplyByBot.get(`${code}:${b.id}`) ?? 0;
      return now - last >= BOT_REPLY_COOLDOWN_MS;
    });
    const pool = freshBots.length > 0 ? freshBots : candidateBots;
    const variedPool = pool.length > 1 ? pool.filter((b) => b.id !== lastReplierId) : pool;
    const chosenBot = mentionedBot ?? pickRandom(variedPool.length > 0 ? variedPool : pool);

    const reply = buildHumanChatReply(message.text, hinglish);
    const targetChannel: ChatChannel = message.channel === 'TEAM' ? 'TEAM' : 'ALL';

    this.lastReplyByRoom.set(code, now);
    this.lastReplyByBot.set(`${code}:${chosenBot.id}`, now);
    this.lastReplierByRoom.set(code, chosenBot.id);

    this.scheduleTask(code, randomMs(1400, 3400), () => {
      this.emitBotChat(code, chosenBot.id, reply.text, targetChannel, /*bypass*/ true);
      if (reply.reaction && targetChannel === 'ALL' && chance(0.32)) {
        this.emitBotReaction(code, chosenBot.id, reply.reaction);
      }
    });
  }

  clearRoom(roomCode: string): void {
    const code = roomCode.toUpperCase();
    const timers = this.roomTimers.get(code);
    if (timers) {
      for (const timer of timers) {
        clearTimeout(timer);
      }
      this.roomTimers.delete(code);
    }
    this.lastProactiveChatByRoom.delete(code);
    this.lastReplyByRoom.delete(code);
    this.lastReplierByRoom.delete(code);

    const prefix = `${code}:`;
    for (const key of this.lastReactionByBot.keys()) {
      if (key.startsWith(prefix)) this.lastReactionByBot.delete(key);
    }
    for (const key of this.lastProactiveChatByBot.keys()) {
      if (key.startsWith(prefix)) this.lastProactiveChatByBot.delete(key);
    }
    for (const key of this.lastReplyByBot.keys()) {
      if (key.startsWith(prefix)) this.lastReplyByBot.delete(key);
    }
  }

  shutdown(): void {
    for (const timers of this.roomTimers.values()) {
      for (const timer of timers) {
        clearTimeout(timer);
      }
    }
    this.roomTimers.clear();
    this.lastReactionByBot.clear();
    this.lastProactiveChatByBot.clear();
    this.lastProactiveChatByRoom.clear();
    this.lastReplyByBot.clear();
    this.lastReplyByRoom.clear();
    this.lastReplierByRoom.clear();
  }

  private getEligibleChatBots(record: ServerRoomRecord, message: ChatMessage) {
    return record.players.filter((seat) => {
      if (!seat.isBot) return false;
      if (record.status === 'IN_GAME' && record.gameState) {
        const gsPlayer = record.gameState.players[seat.id];
        if (!gsPlayer || gsPlayer.isBankrupt) return false;
      }
      if (message.channel === 'TEAM') {
        const botTeamId = record.gameState?.players[seat.id]?.teamId ?? seat.teamId ?? null;
        return Boolean(message.teamId && botTeamId === message.teamId);
      }
      return true;
    });
  }

  private scheduleTask(roomCode: string, delayMs: number, fn: () => void): void {
    const code = roomCode.toUpperCase();
    let set = this.roomTimers.get(code);
    if (!set) {
      set = new Set();
      this.roomTimers.set(code, set);
    }

    const timer = setTimeout(() => {
      set?.delete(timer);
      if (set && set.size === 0) {
        this.roomTimers.delete(code);
      }
      fn();
    }, delayMs);

    timer.unref();
    set.add(timer);
  }

  private emitBotReaction(roomCode: string, botId: string, presetId: ReactionPresetId): void {
    const code = roomCode.toUpperCase();
    const record = this.roomManager.getRoomRecord(code);
    if (!record) return;

    const botSeat = record.players.find((p) => p.id === botId && p.isBot);
    if (!botSeat) return;

    const now = Date.now();
    const key = `${code}:${botId}`;
    const lastSent = this.lastReactionByBot.get(key) ?? 0;
    if (now - lastSent < BOT_REACTION_COOLDOWN_MS) return;

    this.lastReactionByBot.set(key, now);
    this.io.to(code).emit('room:reaction', {
      id: `rx_${now}_${Math.random().toString(36).slice(2, 6)}`,
      roomCode: code,
      playerId: botId,
      kind: PRESET_KINDS[presetId],
      presetId,
      timestamp: now,
    });
  }

  private emitBotChat(
    roomCode: string,
    botId: string,
    text: string,
    channel: ChatChannel = 'ALL',
    bypassProactiveCooldown = false,
  ): void {
    const code = roomCode.toUpperCase();
    const now = Date.now();

    if (!bypassProactiveCooldown) {
      const lastRoom = this.lastProactiveChatByRoom.get(code) ?? 0;
      if (now - lastRoom < ROOM_PROACTIVE_CHAT_COOLDOWN_MS) return;

      const botKey = `${code}:${botId}`;
      const lastBot = this.lastProactiveChatByBot.get(botKey) ?? 0;
      if (now - lastBot < BOT_PROACTIVE_CHAT_COOLDOWN_MS) return;

      this.lastProactiveChatByRoom.set(code, now);
      this.lastProactiveChatByBot.set(botKey, now);
    }

    const saved = this.roomManager.addBotChatMessage(code, botId, text, channel);
    if (!saved) return;

    if (saved.channel === 'TEAM' && saved.teamId) {
      const teamSockets = this.roomManager.getTeamSocketIds(code, saved.teamId);
      for (const sid of teamSockets) {
        this.io.sockets.sockets.get(sid)?.emit('chat:message', saved);
      }
    } else {
      this.io.to(code).emit('chat:message', saved);
    }
  }
}
