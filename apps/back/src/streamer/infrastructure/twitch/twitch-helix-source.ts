import { z } from "zod";
import type { LiveStreamSource } from "../../application/ports";
import type { TwitchAppToken } from "./twitch-app-token";

export const ROCKET_LEAGUE_GAME_ID = "30921";
const HELIX_LOGINS_PER_REQUEST = 100;

const STREAMS_URL = "https://api.twitch.tv/helix/streams";
export const STREAMS_REQUEST_TIMEOUT_MS = 5000;

const streamsResponse = z.object({
  data: z.array(
    z.object({
      game_id: z.string(),
      title: z.string(),
      type: z.string(),
      user_login: z.string(),
      user_name: z.string(),
      viewer_count: z.number().int().nonnegative(),
    }),
  ),
});

export class TwitchHelixSource implements LiveStreamSource {
  constructor(
    private readonly clientId: string,
    private readonly token: TwitchAppToken,
  ) {}

  async findLiveRocketLeague(logins: readonly string[]) {
    const results = await Promise.all(
      Array.from(
        { length: Math.ceil(logins.length / HELIX_LOGINS_PER_REQUEST) },
        async (_, index) =>
          await this.fetchStreams(
            logins.slice(index * HELIX_LOGINS_PER_REQUEST, (index + 1) * HELIX_LOGINS_PER_REQUEST),
          ),
      ),
    );

    return results
      .flat()
      .filter((stream) => stream.type === "live" && stream.game_id === ROCKET_LEAGUE_GAME_ID)
      .map((stream) => ({
        displayName: stream.user_name,
        login: stream.user_login,
        title: stream.title,
        viewerCount: stream.viewer_count,
      }));
  }

  private async fetchStreams(logins: readonly string[]) {
    const url = new URL(STREAMS_URL);
    url.search = new URLSearchParams([
      ...logins.map((login) => ["user_login", login]),
      ["first", String(HELIX_LOGINS_PER_REQUEST)],
    ]).toString();

    let token = await this.token.get();
    let response = await this.request(url, token);

    if (response.status === 401) {
      this.token.invalidate(token);
      token = await this.token.get();
      response = await this.request(url, token);
    }

    if (!response.ok) {
      throw new Error(`Twitch streams request failed with status ${response.status}`);
    }

    return streamsResponse.parse(await response.json()).data;
  }

  private async request(url: URL, token: string) {
    return await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, "Client-Id": this.clientId },
      signal: AbortSignal.timeout(STREAMS_REQUEST_TIMEOUT_MS),
    });
  }
}
