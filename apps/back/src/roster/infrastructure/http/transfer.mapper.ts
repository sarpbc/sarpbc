import type { Transfer as TransferResponse, TransferSide } from "@sarpbc/types";
import { isoDay } from "@sarpbc/utils";
import type { Contract } from "../../domain/contract";
import type { Transfer } from "../../domain/transfer";

const side = ({ team, role }: Contract) =>
  ({
    role,
    team: {
      darkModeImageUrl: team.darkModeImageUrl,
      id: team.id,
      imageUrl: team.imageUrl,
      logoDarkUrl: team.logoDarkUrl,
      logoLightUrl: team.logoLightUrl,
      name: team.name,
      slug: team.slug,
    },
  }) satisfies TransferSide;

export const mapTransfer = ({ id, type, date, sourceUrl, contract, previous }: Transfer) => {
  const { player } = contract;
  const leaving = type === "departure";

  return {
    date: isoDay(date),
    from: leaving ? side(contract) : previous && side(previous),
    id,
    player: {
      id: player.id,
      imageUrl: player.imageUrl,
      name: player.name,
      nationality: player.nationality,
      slug: player.slug,
    },
    sourceUrl,
    to: leaving ? null : side(contract),
    type,
  } satisfies TransferResponse;
};
