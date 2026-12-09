insert into "twitch_streamer" ("login", "display_name") values
  ('zenrll', 'Zen'),
  ('kaydop', 'Kaydop'),
  ('rocketleague', 'Rocket League'),
  ('squishymuffinz', 'SquishyMuffinz'),
  ('johnnyboi_i', 'Johnnyboi_i'),
  ('sunlesskhan', 'SunlessKhan'),
  ('jstn', 'jstn'),
  ('fairypeak', 'Fairy Peak'),
  ('gregan', 'Gregan')
on conflict ("login") do nothing;
