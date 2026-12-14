import {
  BOARD_TILE_COUNT,
  BOT_DIFFICULTIES,
  CHAT_MAX_LENGTH,
  MAX_PLAYERS_HARD_LIMIT,
  MIN_PLAYERS,
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  normalizeMapId,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  SETTINGS_BOUNDS,
  sanitizeTokenEmoji,
} from '@capitalloop/shared';
import { z } from 'zod';

const roomCodeRegex = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;
const controlCharsRegex = /[\u0000-\u001f\u007f]/;

export const mapIdSchema = z
  .enum(['classic-metro', 'corporate-empire', 'luxury-empire', 'global-capitals'])
  .transform((val) => normalizeMapId(val));

export const roomCodeSchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => roomCodeRegex.test(v), {
    message: `Room code must be ${ROOM_CODE_LENGTH} valid characters.`,
  });

export const nicknameSchema = z
  .string()
  .trim()
  .min(NICKNAME_MIN_LENGTH, `Nickname must be at least ${NICKNAME_MIN_LENGTH} characters.`)
  .max(NICKNAME_MAX_LENGTH, `Nickname must be at most ${NICKNAME_MAX_LENGTH} characters.`)
  .refine((v) => !/[<>]/.test(v), 'Nickname cannot contain < or > characters.')
  .refine((v) => !controlCharsRegex.test(v), 'Nickname contains invalid control characters.');

export const tokenEmojiSchema = z
  .string()
  .trim()
  .refine((v) => sanitizeTokenEmoji(v) !== null, {
    message: 'Token must be a single emoji character.',
  });
export const colorHexSchema = z.string().regex(hexColorRegex, 'Invalid hex color.');
export const botDifficultySchema = z.enum(BOT_DIFFICULTIES);

export const botSeedSchema = z.object({
  difficulty: botDifficultySchema,
  nickname: nicknameSchema.optional(),
});

export const createRoomSchema = z.object({
  nickname: nicknameSchema,
  preferredColor: colorHexSchema.optional(),
  preferredTokenEmoji: tokenEmojiSchema.optional(),
  bots: z.array(botSeedSchema).max(MAX_PLAYERS_HARD_LIMIT - 1).optional(),
});

export const joinRoomSchema = z.object({
  roomCode: roomCodeSchema,
  nickname: nicknameSchema,
  preferredColor: colorHexSchema.optional(),
  preferredTokenEmoji: tokenEmojiSchema.optional(),
});

export const authEnvelopeSchema = z.object({
  roomCode: roomCodeSchema,
  playerId: z.string().min(3).max(64),
  sessionToken: z.string().min(32).max(128),
});

export const setReadySchema = authEnvelopeSchema.extend({
  isReady: z.boolean(),
});

export const updateProfileSchema = authEnvelopeSchema.extend({
  color: colorHexSchema.optional(),
  tokenEmoji: tokenEmojiSchema.optional(),
});

export const toggleLockSchema = authEnvelopeSchema.extend({
  isLocked: z.boolean(),
});

export const kickPlayerSchema = authEnvelopeSchema.extend({
  targetPlayerId: z.string().min(3).max(64),
});

export const startKickVoteSchema = authEnvelopeSchema.extend({
  targetPlayerId: z.string().min(3).max(64),
});

export const castKickVoteSchema = authEnvelopeSchema.extend({
  voteId: z.string().min(3).max(64),
  vote: z.enum(['YES', 'NO']),
});

/** Section 17 — host assigns a player to a team (or clears assignment). */
export const assignTeamSchema = authEnvelopeSchema.extend({
  targetPlayerId: z.string().min(3).max(64),
  teamId: z.string().min(1).max(24).nullable(),
});

export const addBotSchema = authEnvelopeSchema.extend({
  difficulty: botDifficultySchema,
  nickname: nicknameSchema.optional(),
});

export const removeBotSchema = authEnvelopeSchema.extend({
  botId: z.string().min(3).max(64),
});

export const updateBotDifficultySchema = authEnvelopeSchema.extend({
  botId: z.string().min(3).max(64),
  difficulty: botDifficultySchema,
});

export const matchmakingJoinSchema = z.object({
  nickname: nicknameSchema,
  mapId: mapIdSchema.default('classic-metro'),
  gameSpeed: z.enum(['NORMAL', 'FAST']).default('NORMAL'),
  targetPlayers: z.number().int().min(MIN_PLAYERS).max(4).default(4),
  preferredColor: colorHexSchema.optional(),
  preferredTokenEmoji: tokenEmojiSchema.optional(),
});

export const partialSettingsSchema = z
  .object({
    mapId: mapIdSchema.optional(),
    maxPlayers: z
      .number()
      .int()
      .min(SETTINGS_BOUNDS.maxPlayers.min)
      .max(SETTINGS_BOUNDS.maxPlayers.max)
      .optional(),
    startingCash: z
      .number()
      .int()
      .min(SETTINGS_BOUNDS.startingCash.min)
      .max(SETTINGS_BOUNDS.startingCash.max)
      .optional(),
    passStartBonus: z
      .number()
      .int()
      .min(SETTINGS_BOUNDS.passStartBonus.min)
      .max(SETTINGS_BOUNDS.passStartBonus.max)
      .optional(),
    vacationBaseReward: z
      .number()
      .int()
      .min(SETTINGS_BOUNDS.vacationBaseReward.min)
      .max(SETTINGS_BOUNDS.vacationBaseReward.max)
      .optional(),
    turnTimerSeconds: z
      .number()
      .int()
      .refine(
        (v) => (SETTINGS_BOUNDS.turnTimerOptions as readonly number[]).includes(v),
        'Invalid turn timer option.',
      )
      .optional(),
    incomeTaxMode: z.enum(['FLAT_200', 'PERCENT_10', 'CHOICE_FLAT_OR_PERCENT']).optional(),
    auctionDeclinedProperties: z.boolean().optional(),
    doubleRentOnColorSet: z.boolean().optional(),
    vacationPotEnabled: z.boolean().optional(),
    evenBuilding: z.boolean().optional(),
    limitedSupply: z.boolean().optional(),
    tradingEnabled: z.boolean().optional(),
    mortgageEnabled: z.boolean().optional(),
    mortgageInterestPercent: z
      .number()
      .int()
      .refine(
        (v) => (SETTINGS_BOUNDS.mortgageInterestOptions as readonly number[]).includes(v),
        'Invalid mortgage interest option.',
      )
      .optional(),
    doublesExtraTurn: z.boolean().optional(),
    threeDoublesToJail: z.boolean().optional(),
    bankruptcyTransferMode: z.enum(['CREDITOR', 'BANK']).optional(),
    gameSpeed: z.enum(['NORMAL', 'FAST']).optional(),
    doubleGoOnExactLand: z.boolean().optional(),
    collectRentInJail: z.boolean().optional(),
    bankLoansEnabled: z.boolean().optional(),
    // CapitalLoop master update — Section 17 (team mode) & Section 15 (auto-remove).
    gameMode: z.enum(['INDIVIDUAL', 'TEAM']).optional(),
    autoRemoveMissedTurns: z
      .number()
      .int()
      .min(0)
      .max(5)
      .refine(
        (v) => (SETTINGS_BOUNDS.autoRemoveMissedTurnsOptions as readonly number[]).includes(v),
        'Invalid missed-turns option.',
      )
      .optional(),
  })
  .strict();

export const updateSettingsSchema = authEnvelopeSchema.extend({
  settings: partialSettingsSchema,
});

export const chatSendSchema = authEnvelopeSchema.extend({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(CHAT_MAX_LENGTH)
    .refine((v) => !controlCharsRegex.test(v), 'Message contains invalid control characters.'),
  channel: z.enum(['ALL', 'TEAM']).optional(),
});

const tileIdSchema = z.number().int().min(0).max(BOARD_TILE_COUNT - 1);

const tradeOfferItemSchema = z.object({
  cash: z.number().int().min(0).max(1_000_000),
  propertyIds: z.array(tileIdSchema).max(28),
  jailFreeCards: z.number().int().min(0).max(2),
});

export const gameActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ROLL_DICE') }),
  z.object({ type: z.literal('BUY_PROPERTY') }),
  z.object({ type: z.literal('DECLINE_PROPERTY') }),
  z.object({ type: z.literal('PLACE_BID'), amount: z.number().int().min(1).max(1_000_000) }),
  z.object({ type: z.literal('PASS_AUCTION') }),
  z.object({ type: z.literal('BUILD_HOUSE'), tileId: tileIdSchema }),
  z.object({ type: z.literal('BUILD_HOTEL'), tileId: tileIdSchema }),
  z.object({ type: z.literal('SELL_HOUSE'), tileId: tileIdSchema }),
  z.object({ type: z.literal('MORTGAGE_PROPERTY'), tileId: tileIdSchema }),
  z.object({ type: z.literal('UNMORTGAGE_PROPERTY'), tileId: tileIdSchema }),
  z.object({ type: z.literal('SELL_PROPERTY'), tileId: tileIdSchema }),
  z.object({
    type: z.literal('TAKE_LOAN'),
    tier: z.enum(['STANDARD', 'EXPRESS']),
    amount: z.number().int().min(100).max(1000),
    collateralTileId: tileIdSchema.nullable().optional(),
  }),
  z.object({
    type: z.literal('REPAY_LOAN'),
    amount: z.number().int().min(10).max(10_000).optional(),
  }),
  z.object({
    type: z.literal('BUYOUT_LOAN'),
    targetPlayerId: z.string().min(3).max(64),
  }),
  z.object({ type: z.literal('PAY_JAIL_BAIL') }),
  z.object({ type: z.literal('USE_JAIL_CARD') }),
  z.object({ type: z.literal('CHOOSE_TAX_OPTION'), choice: z.enum(['FLAT', 'PERCENT']) }),
  z.object({ type: z.literal('ACKNOWLEDGE_CARD') }),
  z.object({
    type: z.literal('PROPOSE_TRADE'),
    recipientId: z.string().min(3).max(64),
    offered: tradeOfferItemSchema,
    requested: tradeOfferItemSchema,
  }),
  z.object({ type: z.literal('ACCEPT_TRADE'), tradeId: z.string().min(3).max(64) }),
  z.object({ type: z.literal('REJECT_TRADE'), tradeId: z.string().min(3).max(64) }),
  z.object({ type: z.literal('CANCEL_TRADE'), tradeId: z.string().min(3).max(64) }),
  z.object({
    type: z.literal('COUNTER_TRADE'),
    tradeId: z.string().min(3).max(64),
    offered: tradeOfferItemSchema,
    requested: tradeOfferItemSchema,
  }),
  z.object({ type: z.literal('REQUEST_EXTRA_TIME') }),
  z.object({ type: z.literal('GRANT_EXTRA_TIME') }),
  z.object({ type: z.literal('PAY_DEBT') }),
  z.object({ type: z.literal('DECLARE_BANKRUPTCY') }),
  z.object({ type: z.literal('END_TURN') }),
]);

export const gameActionEnvelopeSchema = authEnvelopeSchema.extend({
  action: gameActionSchema,
});
