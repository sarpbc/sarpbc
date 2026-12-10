use replay_worker::analysis::{Platform, PlayerAnalysis, analyze};

const FIXTURE: &[u8] = include_bytes!("fixtures/soccar-3v3.replay");

fn player<'a>(players: &'a [PlayerAnalysis], name: &str) -> &'a PlayerAnalysis {
    players
        .iter()
        .find(|player| player.name == name)
        .unwrap_or_else(|| panic!("{name} is missing"))
}

#[test]
fn reads_the_replay_identity_and_score() {
    let replay = analyze(FIXTURE).unwrap();
    assert_eq!(
        replay.rocket_league_id.as_deref(),
        Some("0A3FFAB211F0942D7A79539210B8E4A9")
    );
    assert_eq!((replay.blue_goals, replay.orange_goals), (1, 2));
    assert_eq!(replay.duration_seconds, 304.7);
    // The last goal ends the match, so no kickoff follows it.
    assert_eq!(replay.kickoffs, 3);

    let mut roster: Vec<_> = replay
        .players
        .iter()
        .map(|p| {
            (
                p.team,
                p.name.as_str(),
                p.platform,
                p.platform_id.as_deref(),
            )
        })
        .collect();
    roster.sort();
    assert_eq!(
        roster,
        [
            (0, "Foam", Platform::Steam, Some("76561198822947400")),
            (0, "peach", Platform::Steam, Some("76561198406520145")),
            (0, "sean k.", Platform::Steam, Some("76561198365989057")),
            (1, "Moss", Platform::Steam, Some("76561198314939860")),
            (1, "flashkep", Platform::Steam, Some("76561198989227513")),
            (1, "sanzo*", Platform::Steam, Some("76561198371073705")),
        ]
    );
    assert_eq!(player(&replay.players, "flashkep").score, 450);
    assert_eq!(player(&replay.players, "sanzo*").kickoff_first_touches, 1);
}

#[test]
fn demolitions_balance_between_teams() {
    let replay = analyze(FIXTURE).unwrap();
    let inflicted: u32 = replay.players.iter().map(|p| p.demolitions).sum();
    let taken: u32 = replay.players.iter().map(|p| p.demolitions_taken).sum();
    assert_eq!(inflicted, taken);
    assert_eq!(taken, 4);
    assert_eq!(player(&replay.players, "Moss").demolitions_taken, 2);
}

#[test]
fn statistics_stay_in_plausible_ranges() {
    let replay = analyze(FIXTURE).unwrap();
    let touches: u32 = replay.players.iter().map(|p| p.touches).sum();
    assert!((150..=350).contains(&touches), "{touches} touches");
    let possession: f64 = replay.players.iter().map(|p| p.possession_seconds).sum();
    assert!(possession <= replay.duration_seconds + 1.0);
    let kickoffs: u32 = replay.players.iter().map(|p| p.kickoff_first_touches).sum();
    assert_eq!(kickoffs, replay.kickoffs);

    for p in &replay.players {
        let name = &p.name;
        assert!(
            (15..=80).contains(&p.touches),
            "{name}: {} touches",
            p.touches
        );
        assert!(p.aerial_touches <= p.touches, "{name}");
        assert!(
            (5..=30).contains(&p.big_pads),
            "{name}: {} big pads",
            p.big_pads
        );
        assert!(
            (15..=100).contains(&p.small_pads),
            "{name}: {} small",
            p.small_pads
        );
        assert!(p.stolen_big_pads <= p.big_pads, "{name}");
        assert!((20.0..=80.0).contains(&p.average_boost), "{name}");
        assert!((1000.0..=2300.0).contains(&p.average_speed), "{name}");
        assert!(
            p.seconds_defensive_third + p.seconds_offensive_third <= p.seconds_played,
            "{name}"
        );
        let behind = p.seconds_behind_ball / p.seconds_played;
        assert!(
            (0.5..=0.85).contains(&behind),
            "{name}: {behind} behind the ball"
        );
        assert!(p.seconds_last_defender < p.seconds_played, "{name}");
        assert!(p.seconds_supersonic < p.seconds_played, "{name}");
    }
}

#[test]
fn heatmaps_cover_the_live_time_of_each_player() {
    let replay = analyze(FIXTURE).unwrap();
    for p in &replay.players {
        let name = &p.name;
        assert_eq!(p.heatmap.len(), 720, "{name}");
        let tenths: u32 = p.heatmap.iter().sum();
        let expected = p.seconds_played * 10.0;
        assert!(
            (f64::from(tenths) - expected).abs() <= expected * 0.02,
            "{name}: {tenths} tenths for {} seconds",
            p.seconds_played
        );
    }
}
