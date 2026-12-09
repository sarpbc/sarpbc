import type { TournamentEvent } from "../../../tournament/infrastructure/competition-persistence";

export class EventBallchasingGroup {
  id!: string;
  event!: TournamentEvent;
  groupId!: string;
  updatedAt = new Date();
}
