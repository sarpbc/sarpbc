use std::future::Future;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::analysis::{self, PARSER_VERSION, ReplayAnalysis};

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Claim {
    pub job_id: String,
    pub lease_id: String,
    pub ballchasing_id: String,
    pub lease_expires_at: String,
    pub file: ClaimFile,
}

#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum ClaimFile {
    Stored { url: String },
    Upload { url: String },
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobResult {
    pub lease_id: String,
    pub parser_version: u32,
    pub file_size: usize,
    pub replay: ReplayAnalysis,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JobFailure {
    pub lease_id: String,
    pub error: String,
    pub retryable: bool,
}

#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum FetchError {
    #[error("Ballchasing no longer has this replay.")]
    NotFound,
    #[error("{0}")]
    Failed(String),
}

pub trait ReplaySource {
    fn download(&self, url: &str) -> impl Future<Output = Result<Vec<u8>, FetchError>>;
    fn upload(&self, url: &str, bytes: Vec<u8>) -> impl Future<Output = Result<(), FetchError>>;
    fn ballchasing(&self, replay_id: &str) -> impl Future<Output = Result<Vec<u8>, FetchError>>;
}

#[derive(Debug, Clone, PartialEq)]
pub enum Outcome {
    Analysed(Box<JobResult>),
    Failed(JobFailure),
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Timings {
    pub fetch: Duration,
    pub analysis: Duration,
}

pub async fn process(claim: &Claim, source: &impl ReplaySource) -> (Outcome, Timings) {
    let mut timings = Timings::default();
    let failed = |error: String, retryable: bool| {
        Outcome::Failed(JobFailure {
            lease_id: claim.lease_id.clone(),
            error,
            retryable,
        })
    };

    let started = Instant::now();
    let bytes = match &claim.file {
        ClaimFile::Stored { url } => source.download(url).await.map_err(|error| {
            failed(
                format!("The stored replay could not be read: {error}"),
                true,
            )
        }),
        ClaimFile::Upload { url } => match source.ballchasing(&claim.ballchasing_id).await {
            Err(FetchError::NotFound) => Err(failed(FetchError::NotFound.to_string(), false)),
            Err(error) => Err(failed(
                format!("The replay could not be downloaded from Ballchasing: {error}"),
                true,
            )),
            Ok(bytes) => source
                .upload(url, bytes.clone())
                .await
                .map(|()| bytes)
                .map_err(|error| failed(format!("The replay could not be stored: {error}"), true)),
        },
    };
    timings.fetch = started.elapsed();
    let bytes = match bytes {
        Ok(bytes) => bytes,
        Err(outcome) => return (outcome, timings),
    };

    let started = Instant::now();
    let analysed = analysis::analyze(&bytes);
    timings.analysis = started.elapsed();
    let outcome = match analysed {
        Ok(replay) => Outcome::Analysed(Box::new(JobResult {
            lease_id: claim.lease_id.clone(),
            parser_version: PARSER_VERSION,
            file_size: bytes.len(),
            replay,
        })),
        Err(error) => failed(format!("The replay could not be analysed: {error}"), false),
    };
    (outcome, timings)
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use super::*;

    #[derive(Default)]
    struct FakeSource {
        stored: Option<Vec<u8>>,
        ballchasing: Option<Result<Vec<u8>, FetchError>>,
        uploads: RefCell<Vec<(String, usize)>>,
    }

    impl ReplaySource for FakeSource {
        async fn download(&self, _url: &str) -> Result<Vec<u8>, FetchError> {
            self.stored
                .clone()
                .ok_or_else(|| FetchError::Failed("missing".into()))
        }

        async fn upload(&self, url: &str, bytes: Vec<u8>) -> Result<(), FetchError> {
            self.uploads
                .borrow_mut()
                .push((url.to_string(), bytes.len()));
            Ok(())
        }

        async fn ballchasing(&self, _replay_id: &str) -> Result<Vec<u8>, FetchError> {
            self.ballchasing.clone().expect("Ballchasing not expected")
        }
    }

    fn claim(file: ClaimFile) -> Claim {
        Claim {
            job_id: "job".into(),
            lease_id: "lease".into(),
            ballchasing_id: "replay".into(),
            lease_expires_at: "2026-12-10T22:00:00Z".into(),
            file,
        }
    }

    fn failure(outcome: Outcome) -> JobFailure {
        match outcome {
            Outcome::Failed(failure) => failure,
            Outcome::Analysed(_) => panic!("expected a failure"),
        }
    }

    #[tokio::test]
    async fn uploads_a_ballchasing_download_before_analysing_it() {
        let source = FakeSource {
            ballchasing: Some(Ok(b"not a replay".to_vec())),
            ..FakeSource::default()
        };
        let (outcome, _) = process(
            &claim(ClaimFile::Upload {
                url: "put-url".into(),
            }),
            &source,
        )
        .await;
        assert_eq!(*source.uploads.borrow(), [("put-url".to_string(), 12)]);
        let failure = failure(outcome);
        assert_eq!(failure.lease_id, "lease");
        assert!(!failure.retryable);
    }

    #[tokio::test]
    async fn a_replay_ballchasing_lost_is_not_retried() {
        let source = FakeSource {
            ballchasing: Some(Err(FetchError::NotFound)),
            ..FakeSource::default()
        };
        let (outcome, _) = process(&claim(ClaimFile::Upload { url: "u".into() }), &source).await;
        assert_eq!(
            failure(outcome),
            JobFailure {
                lease_id: "lease".into(),
                error: "Ballchasing no longer has this replay.".into(),
                retryable: false,
            }
        );
        assert!(source.uploads.borrow().is_empty());
    }

    #[tokio::test]
    async fn transfer_errors_are_retried() {
        let source = FakeSource {
            ballchasing: Some(Err(FetchError::Failed("status 500".into()))),
            ..FakeSource::default()
        };
        let (outcome, _) = process(&claim(ClaimFile::Upload { url: "u".into() }), &source).await;
        assert!(failure(outcome).retryable);
        let (outcome, _) = process(
            &claim(ClaimFile::Stored { url: "g".into() }),
            &FakeSource::default(),
        )
        .await;
        assert!(failure(outcome).retryable);
    }

    #[test]
    fn reads_both_claim_file_kinds() {
        let claim: Claim = serde_json::from_str(
            r#"{"jobId":"j","leaseId":"l","ballchasingId":"b","leaseExpiresAt":"t",
                "file":{"kind":"stored","url":"https://r2/get"}}"#,
        )
        .unwrap();
        assert_eq!(
            claim.file,
            ClaimFile::Stored {
                url: "https://r2/get".into()
            }
        );
        let file: ClaimFile =
            serde_json::from_str(r#"{"kind":"upload","url":"https://r2/put"}"#).unwrap();
        assert_eq!(
            file,
            ClaimFile::Upload {
                url: "https://r2/put".into()
            }
        );
    }
}
