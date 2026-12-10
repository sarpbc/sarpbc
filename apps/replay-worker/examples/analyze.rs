//! Prints the analysis of a replay file: `cargo run --release --example analyze -- file.replay`.

use std::time::Instant;

fn main() {
    let path = std::env::args()
        .nth(1)
        .expect("usage: analyze <file.replay>");
    let data = std::fs::read(&path).expect("readable replay file");
    let started = Instant::now();
    let analysis = replay_worker::analysis::analyze(&data).expect("analysable replay");
    let elapsed = started.elapsed();
    let json = serde_json::to_string(&analysis).expect("serializable analysis");
    println!(
        "file {} bytes, analysis {} ms, result {} bytes, kickoffs {}",
        data.len(),
        elapsed.as_millis(),
        json.len(),
        analysis.kickoffs
    );
    println!(
        "{}",
        serde_json::to_string_pretty(&analysis).expect("serializable analysis")
    );
}
