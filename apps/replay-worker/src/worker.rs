//! The claim, process and report cycle.

use std::fmt;
use std::time::{Duration, Instant};

use tokio::time::sleep;

use crate::api::{ApiError, JobApi, Report};
use crate::job::{Outcome, ReplaySource, Timings, process};

/// Pauses before each new attempt at reporting a job to the API.
pub const REPORT_RETRY_DELAYS: [Duration; 3] = [
    Duration::from_secs(2),
    Duration::from_secs(10),
    Duration::from_secs(30),
];

/// What one cycle did.
#[derive(Debug)]
pub enum Step {
    /// No job was waiting.
    Idle,
    Job(JobLog),
}

/// One log line per job.
#[derive(Debug)]
pub struct JobLog {
    pub job_id: String,
    pub ballchasing_id: String,
    pub outcome: &'static str,
    pub error: Option<String>,
    pub timings: Timings,
    pub total: Duration,
}

impl fmt::Display for JobLog {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(
            f,
            "job={} replay={} outcome={} fetch_ms={} analysis_ms={} total_ms={}",
            self.job_id,
            self.ballchasing_id,
            self.outcome,
            self.timings.fetch.as_millis(),
            self.timings.analysis.as_millis(),
            self.total.as_millis()
        )?;
        if let Some(error) = &self.error {
            write!(f, " error={error:?}")?;
        }
        Ok(())
    }
}

/// Claims one job, processes it and reports the outcome.
pub async fn run_once(api: &impl JobApi, source: &impl ReplaySource) -> Result<Step, ApiError> {
    let Some(claim) = api.claim().await? else {
        return Ok(Step::Idle);
    };
    let started = Instant::now();
    let (outcome, timings) = process(&claim, source).await;
    let mut error = match &outcome {
        Outcome::Failed(failure) => Some(failure.error.clone()),
        Outcome::Analysed(_) => None,
    };
    let mut attempts = REPORT_RETRY_DELAYS.iter();
    let report = loop {
        let report = match &outcome {
            Outcome::Analysed(result) => api.complete(&claim.job_id, result).await,
            Outcome::Failed(failure) => api.fail(&claim.job_id, failure).await,
        };
        match (report, attempts.next()) {
            (Ok(report), _) => break Ok(report),
            (Err(_), Some(delay)) => sleep(*delay).await,
            (Err(report_error), None) => break Err(report_error),
        }
    };
    let outcome = match (report, &outcome) {
        (Ok(Report::Accepted), Outcome::Analysed(_)) => "done",
        (Ok(Report::Accepted), Outcome::Failed(_)) => "failed",
        (Ok(Report::LeaseLost), _) => "lease_lost",
        (Err(report_error), _) => {
            error = Some(report_error.to_string());
            "report_failed"
        }
    };
    Ok(Step::Job(JobLog {
        job_id: claim.job_id,
        ballchasing_id: claim.ballchasing_id,
        outcome,
        error,
        timings,
        total: started.elapsed(),
    }))
}

#[cfg(test)]
mod tests {
    use std::cell::RefCell;

    use reqwest::StatusCode;

    use super::*;
    use crate::job::{Claim, ClaimFile, FetchError, JobFailure, JobResult};

    struct FakeApi {
        claims: RefCell<Vec<Claim>>,
        answers: RefCell<Vec<Result<Report, StatusCode>>>,
        failures: RefCell<Vec<(String, JobFailure)>>,
    }

    impl FakeApi {
        fn new(claims: Vec<Claim>, answers: Vec<Result<Report, StatusCode>>) -> Self {
            Self {
                claims: RefCell::new(claims),
                answers: RefCell::new(answers),
                failures: RefCell::default(),
            }
        }

        fn answer(&self) -> Result<Report, ApiError> {
            self.answers
                .borrow_mut()
                .remove(0)
                .map_err(ApiError::Status)
        }
    }

    impl JobApi for FakeApi {
        async fn claim(&self) -> Result<Option<Claim>, ApiError> {
            Ok(self.claims.borrow_mut().pop())
        }

        async fn complete(&self, _job_id: &str, _result: &JobResult) -> Result<Report, ApiError> {
            self.answer()
        }

        async fn fail(&self, job_id: &str, failure: &JobFailure) -> Result<Report, ApiError> {
            self.failures
                .borrow_mut()
                .push((job_id.to_string(), failure.clone()));
            self.answer()
        }
    }

    struct Gone;

    impl ReplaySource for Gone {
        async fn download(&self, _url: &str) -> Result<Vec<u8>, FetchError> {
            Err(FetchError::NotFound)
        }

        async fn upload(&self, _url: &str, _bytes: Vec<u8>) -> Result<(), FetchError> {
            Ok(())
        }

        async fn ballchasing(&self, _replay_id: &str) -> Result<Vec<u8>, FetchError> {
            Err(FetchError::NotFound)
        }
    }

    fn claim() -> Claim {
        Claim {
            job_id: "job-1".into(),
            lease_id: "lease-1".into(),
            ballchasing_id: "abc".into(),
            lease_expires_at: "2026-12-10T22:00:00Z".into(),
            file: ClaimFile::Upload { url: "put".into() },
        }
    }

    #[tokio::test]
    async fn idles_without_a_job() {
        let api = FakeApi::new(vec![], vec![]);
        assert!(matches!(run_once(&api, &Gone).await, Ok(Step::Idle)));
    }

    #[tokio::test(start_paused = true)]
    async fn reports_a_failure_and_retries_the_report() {
        let api = FakeApi::new(
            vec![claim()],
            vec![Err(StatusCode::BAD_GATEWAY), Ok(Report::Accepted)],
        );
        let Ok(Step::Job(log)) = run_once(&api, &Gone).await else {
            panic!("expected a job");
        };
        assert_eq!(log.outcome, "failed");
        let failures = api.failures.borrow();
        assert_eq!(failures.len(), 2);
        assert_eq!(failures[0].0, "job-1");
        assert_eq!(failures[0].1.lease_id, "lease-1");
        assert!(!failures[0].1.retryable);
        assert!(
            log.to_string()
                .starts_with("job=job-1 replay=abc outcome=failed")
        );
    }

    #[tokio::test(start_paused = true)]
    async fn gives_up_reporting_after_the_last_retry() {
        let api = FakeApi::new(vec![claim()], vec![Err(StatusCode::BAD_GATEWAY); 4]);
        let Ok(Step::Job(log)) = run_once(&api, &Gone).await else {
            panic!("expected a job");
        };
        assert_eq!(log.outcome, "report_failed");
    }

    #[tokio::test]
    async fn a_lost_lease_is_logged() {
        let api = FakeApi::new(vec![claim()], vec![Ok(Report::LeaseLost)]);
        let Ok(Step::Job(log)) = run_once(&api, &Gone).await else {
            panic!("expected a job");
        };
        assert_eq!(log.outcome, "lease_lost");
    }
}
