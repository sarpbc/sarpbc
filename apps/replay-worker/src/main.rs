use std::process::ExitCode;
use std::time::Duration;

use replay_worker::api::HttpJobApi;
use replay_worker::ballchasing::HttpReplaySource;
use replay_worker::config::Config;
use replay_worker::worker::{Step, run_once};
use tokio::time::sleep;

const API_TIMEOUT: Duration = Duration::from_secs(120);
const CONNECT_TIMEOUT: Duration = Duration::from_secs(15);

async fn shutdown() {
    #[cfg(unix)]
    {
        let mut terminate =
            tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
                .expect("SIGTERM handler");
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = terminate.recv() => {}
        }
    }
    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

async fn work(config: Config) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .connect_timeout(CONNECT_TIMEOUT)
        .timeout(API_TIMEOUT)
        .build()
        .map_err(|error| format!("HTTP client: {error}"))?;
    let api = HttpJobApi::new(client.clone(), &config.api_url, config.token);
    let source = HttpReplaySource::new(client, config.ballchasing_api_key);
    println!(
        "replay-worker started: api={} poll_interval_s={}",
        config.api_url,
        config.poll_interval.as_secs()
    );
    loop {
        match run_once(&api, &source).await {
            Ok(Step::Job(log)) => println!("{log}"),
            Ok(Step::Idle) => sleep(config.poll_interval).await,
            Err(error) => {
                eprintln!("claim failed: {error}");
                sleep(config.poll_interval).await;
            }
        }
    }
}

#[tokio::main]
async fn main() -> ExitCode {
    let config = match Config::from_env(|name| std::env::var(name).ok()) {
        Ok(config) => config,
        Err(error) => {
            eprintln!("replay-worker: {error}");
            return ExitCode::FAILURE;
        }
    };
    tokio::select! {
        result = work(config) => match result {
            Ok(()) => ExitCode::SUCCESS,
            Err(error) => {
                eprintln!("replay-worker: {error}");
                ExitCode::FAILURE
            }
        },
        () = shutdown() => {
            println!("replay-worker stopping");
            ExitCode::SUCCESS
        }
    }
}
