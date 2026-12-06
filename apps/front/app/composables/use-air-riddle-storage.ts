import { isNonEmptyString } from "@sarpbc/utils";
import * as z from "zod";
import type { AirRiddleAnswer } from "@sarpbc/types";
import { AirRiddleResultEnum } from "~/enums/airriddle-result.enum";

const AIR_RIDDLE_STORAGE_KEY = "sarpbc:air-riddle";

/** The API's calendar day: a new player is drawn at midnight in this zone. */
export const AIR_RIDDLE_TIMEZONE = "Europe/Berlin";

export const AIR_RIDDLE_MAX_ATTEMPTS = 6;

const answerSchema = z.object({
  name: z.string(),
  player: z
    .object({
      imageUrl: z.string().nullable(),
      nationality: z.string().nullable(),
      slug: z.string(),
      team: z
        .object({
          darkModeImageUrl: z.string().nullable(),
          imageUrl: z.string().nullable(),
          logoDarkUrl: z.string().nullable(),
          logoLightUrl: z.string().nullable(),
          name: z.string(),
          slug: z.string(),
        })
        .nullable(),
    })
    .nullable(),
}) satisfies z.ZodType<AirRiddleAnswer>;

const storedStateSchema = z
  .object({
    answer: answerSchema.optional(),
    attempts: z
      .array(
        z.object({
          letters: z.array(z.string()),
          results: z.array(z.enum(AirRiddleResultEnum)).optional(),
        }),
      )
      .max(AIR_RIDDLE_MAX_ATTEMPTS),
    date: z.string(),
    isGameOver: z.boolean(),
    isWon: z.boolean(),
    targetLength: z.number().positive(),
  })
  .refine((state) =>
    state.attempts.every(
      (attempt) =>
        attempt.letters.length === state.targetLength &&
        (attempt.results === undefined || attempt.results.length === state.targetLength),
    ),
  );

type AirRiddleStoredState = z.infer<typeof storedStateSchema>;

// WARNING: the date key must match the API calendar day (Europe/Berlin).
const getAirRiddleDateKey = () =>
  new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: AIR_RIDDLE_TIMEZONE,
    year: "numeric",
  }).format(new Date());

const parseStoredState = (raw: string | null) => {
  if (!isNonEmptyString(raw)) {
    return null;
  }

  try {
    const parsed = storedStateSchema.safeParse(JSON.parse(raw));

    return parsed.success && parsed.data.date === getAirRiddleDateKey() ? parsed.data : null;
  } catch {
    return null;
  }
};

export const loadAirRiddleStoredState = function loadAirRiddleStoredState() {
  if (!import.meta.client) {
    return null;
  }

  const stored = parseStoredState(localStorage.getItem(AIR_RIDDLE_STORAGE_KEY));

  if (!stored) {
    localStorage.removeItem(AIR_RIDDLE_STORAGE_KEY);
  }

  return stored;
};

export const saveAirRiddleStoredState = function saveAirRiddleStoredState(
  state: Omit<AirRiddleStoredState, "date">,
) {
  if (!import.meta.client) {
    return;
  }

  localStorage.setItem(
    AIR_RIDDLE_STORAGE_KEY,
    JSON.stringify({ date: getAirRiddleDateKey(), ...state } satisfies AirRiddleStoredState),
  );
};
