use std::io::Write as _;
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::thread::sleep;
use std::time::{Duration, Instant};

use serde_json::{Value, json};

const TICK: Duration = Duration::from_millis(100);

fn send(stream: &mut TcpStream, event: &str, data: &Value) -> std::io::Result<()> {
    stream.write_all(
        json!({ "Event": event, "Data": data.to_string() })
            .to_string()
            .as_bytes(),
    )
}

fn player(name: &str, team: u8) -> Value {
    json!({ "Name": name, "Shortcut": 1, "TeamNum": team })
}

fn state(clock: u64, score: [u32; 2], replay: bool) -> Value {
    json!({
        "MatchGuid": "FAKE",
        "Players": [player("Ana", 0), player("Bo", 0), player("Cy", 1), player("Dee", 1)],
        "Game": {
            "Teams": [
                { "Name": "Blue", "TeamNum": 0, "Score": score[0] },
                { "Name": "Orange", "TeamNum": 1, "Score": score[1] },
            ],
            "TimeSeconds": clock,
            "bOvertime": false,
            "bReplay": replay,
            "bHasTarget": true,
            "Target": player("Ana", 0),
            "Arena": "Stadium_P",
            "PlaylistId": 11,
        },
    })
}

fn stat(name: &str, target: Value) -> Value {
    json!({ "MatchGuid": "FAKE", "EventName": name, "Type": name, "MainTarget": target })
}

/// Plays a scripted match on the Stats API port: a save and an assisted aerial goal by Ana, then an epic save by Cy.
fn main() -> std::io::Result<()> {
    let port: u16 = std::env::args()
        .nth(1)
        .map_or(49123, |port| port.parse().expect("a port"));
    let (mut stream, _) = TcpListener::bind((Ipv4Addr::LOCALHOST, port))?.accept()?;
    let started = Instant::now();
    let mut script: Vec<(u64, &str, Value)> = vec![
        (0, "MatchCreated", json!({})),
        (14, "StatfeedEvent", stat("Save", player("Ana", 0))),
        (
            20,
            "GoalScored",
            json!({ "GoalSpeed": 115.2, "Scorer": player("Ana", 0), "Assister": player("Bo", 0) }),
        ),
        (20, "StatfeedEvent", stat("AerialGoal", player("Ana", 0))),
        (23, "GoalReplayStart", json!({})),
        (29, "GoalReplayEnd", json!({})),
        (40, "StatfeedEvent", stat("EpicSave", player("Cy", 1))),
        (45, "MatchEnded", json!({ "WinnerTeamNum": 0 })),
        (50, "MatchDestroyed", json!({})),
    ];

    script.reverse();

    while let Some((at, event, data)) = script.last() {
        let elapsed = started.elapsed().as_secs();

        if elapsed >= *at {
            println!("{elapsed:>3}s {event}");
            send(&mut stream, event, data)?;
            script.pop();

            continue;
        }

        let score = if elapsed >= 20 { [1, 0] } else { [0, 0] };

        send(
            &mut stream,
            "UpdateState",
            &state(300 - elapsed, score, (23..29).contains(&elapsed)),
        )?;
        sleep(TICK);
    }

    Ok(())
}
