<template>
  <HubRail :title="$t('components.game.sidebarPromo.heading')" :to="$localePath('/game')">
    <HubCard>
      <GameListItem v-for="game in GAMES" :key="game.to" :game />
    </HubCard>
  </HubRail>
</template>
