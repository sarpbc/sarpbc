import { z } from "zod";

export const attachReplayFields = {
  blueParticipantId: z.string().trim().min(1).max(255),
  gameNumber: z.number().int(),
  matchId: z.string().trim().min(1).max(255),
  replay: z.string().trim().min(1).max(500),
};

export const AttachReplayDto = z.strictObject(attachReplayFields);

export type AttachReplayInput = z.infer<typeof AttachReplayDto>;

export const AppendReplayDto = AttachReplayDto.pick({ blueParticipantId: true, replay: true });

export type AppendReplayInput = z.infer<typeof AppendReplayDto>;
