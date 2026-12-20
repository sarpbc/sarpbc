//! Replay file downloads from Ballchasing and presigned storage transfers.

use std::time::Duration;

use reqwest::{StatusCode, header};
use tokio::sync::Mutex;
use tokio::time::{Instant, sleep, sleep_until};

use crate::job::{FetchError, ReplaySource};

const API_URL: &str = "https://ballchasing.com/api";
/// Minimum spacing between two Ballchasing downloads.
pub const DOWNLOAD_SPACING: Duration = Duration::from_secs(2);
/// Retries after a `429` before the job fails.
pub const MAX_RATE_LIMIT_RETRIES: u32 = 8;
const FIRST_BACKOFF: Duration = Duration::from_secs(15);
const MAX_BACKOFF: Duration = Duration::from_secs(600);

/// Delay before retry number `attempt` (from 0) after a `429`.
pub fn retry_delay(attempt: u32, retry_after: Option<&str>) -> Duration {
    // WARNING: Ballchasing answers 429 with `retry-after: 0`, so 0 cannot mean retry now.
    if let Some(seconds) = retry_after
        .and_then(|value| value.trim().parse::<u64>().ok())
        .filter(|seconds| *seconds > 0)
    {
        return Duration::from_secs(seconds);
    }
    FIRST_BACKOFF
        .saturating_mul(2u32.saturating_pow(attempt))
        .min(MAX_BACKOFF)
}

/// Transfers replay files over HTTP.
pub struct HttpReplaySource {
    client: reqwest::Client,
    api_key: String,
    next_download: Mutex<Instant>,
}

impl HttpReplaySource {
    pub fn new(client: reqwest::Client, api_key: String) -> Self {
        Self {
            client,
            api_key,
            next_download: Mutex::new(Instant::now()),
        }
    }

    async fn wait_for_slot(&self) {
        let mut next = self.next_download.lock().await;
        sleep_until(*next).await;
        *next = Instant::now() + DOWNLOAD_SPACING;
    }
}

fn failed(error: impl std::fmt::Display) -> FetchError {
    FetchError::Failed(error.to_string())
}

impl ReplaySource for HttpReplaySource {
    async fn download(&self, url: &str) -> Result<Vec<u8>, FetchError> {
        let response = self.client.get(url).send().await.map_err(failed)?;
        if !response.status().is_success() {
            return Err(failed(format!("storage answered {}", response.status())));
        }
        Ok(response.bytes().await.map_err(failed)?.to_vec())
    }

    async fn upload(&self, url: &str, bytes: Vec<u8>) -> Result<(), FetchError> {
        let response = self
            .client
            .put(url)
            .header(header::CONTENT_TYPE, "application/octet-stream")
            .body(bytes)
            .send()
            .await
            .map_err(failed)?;
        if response.status().is_success() {
            Ok(())
        } else {
            Err(failed(format!("storage answered {}", response.status())))
        }
    }

    async fn ballchasing(&self, replay_id: &str) -> Result<Vec<u8>, FetchError> {
        let url = format!(
            "{API_URL}/replays/{}/file",
            replay_id.replace(|c: char| !c.is_ascii_alphanumeric() && c != '-', "")
        );
        let mut attempt = 0;
        loop {
            self.wait_for_slot().await;
            let response = self
                .client
                .get(&url)
                .header(header::AUTHORIZATION, &self.api_key)
                .send()
                .await
                .map_err(failed)?;
            match response.status() {
                status if status.is_success() => {
                    return Ok(response.bytes().await.map_err(failed)?.to_vec());
                }
                StatusCode::NOT_FOUND => return Err(FetchError::NotFound),
                StatusCode::TOO_MANY_REQUESTS if attempt < MAX_RATE_LIMIT_RETRIES => {
                    let retry_after = response
                        .headers()
                        .get(header::RETRY_AFTER)
                        .and_then(|value| value.to_str().ok());
                    sleep(retry_delay(attempt, retry_after)).await;
                    attempt += 1;
                }
                StatusCode::TOO_MANY_REQUESTS => {
                    return Err(failed("Ballchasing kept answering 429"));
                }
                status => return Err(failed(format!("Ballchasing answered {status}"))),
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn backs_off_exponentially_unless_told_how_long() {
        assert_eq!(retry_delay(0, None), Duration::from_secs(15));
        assert_eq!(retry_delay(2, Some("0")), Duration::from_secs(60));
        assert_eq!(retry_delay(7, None), Duration::from_secs(600));
        assert_eq!(retry_delay(3, Some(" 42 ")), Duration::from_secs(42));
        assert_eq!(retry_delay(1, Some("soon")), Duration::from_secs(30));
    }
}
