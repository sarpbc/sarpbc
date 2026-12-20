//! Client of the sarpbc.org replay analysis endpoints.

use std::future::Future;

use reqwest::StatusCode;
use serde::Serialize;

use crate::job::{Claim, JobFailure, JobResult};

/// How the API received a report.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Report {
    Accepted,
    /// The lease expired or another worker holds the job.
    LeaseLost,
}

/// Why a call to the API failed.
#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error("the API could not be reached: {0}")]
    Network(#[from] reqwest::Error),
    #[error("the API answered {0}")]
    Status(StatusCode),
}

/// The job endpoints the worker uses.
pub trait JobApi {
    fn claim(&self) -> impl Future<Output = Result<Option<Claim>, ApiError>>;
    fn complete(
        &self,
        job_id: &str,
        result: &JobResult,
    ) -> impl Future<Output = Result<Report, ApiError>>;
    fn fail(
        &self,
        job_id: &str,
        failure: &JobFailure,
    ) -> impl Future<Output = Result<Report, ApiError>>;
}

/// HTTP client of the API, authenticated with the worker token.
pub struct HttpJobApi {
    client: reqwest::Client,
    base_url: String,
    token: String,
}

impl HttpJobApi {
    pub fn new(client: reqwest::Client, base_url: &str, token: String) -> Self {
        Self {
            client,
            base_url: base_url.trim_end_matches('/').to_string(),
            token,
        }
    }

    async fn report(&self, path: String, body: &impl Serialize) -> Result<Report, ApiError> {
        let response = self
            .client
            .post(format!("{}{path}", self.base_url))
            .bearer_auth(&self.token)
            .json(body)
            .send()
            .await?;
        match response.status() {
            StatusCode::CONFLICT => Ok(Report::LeaseLost),
            status if status.is_success() => Ok(Report::Accepted),
            status => Err(ApiError::Status(status)),
        }
    }
}

impl JobApi for HttpJobApi {
    async fn claim(&self) -> Result<Option<Claim>, ApiError> {
        let response = self
            .client
            .post(format!("{}/replay-analysis/claim", self.base_url))
            .bearer_auth(&self.token)
            .send()
            .await?;
        match response.status() {
            StatusCode::NO_CONTENT => Ok(None),
            status if status.is_success() => Ok(Some(response.json().await?)),
            status => Err(ApiError::Status(status)),
        }
    }

    async fn complete(&self, job_id: &str, result: &JobResult) -> Result<Report, ApiError> {
        self.report(format!("/replay-analysis/jobs/{job_id}/result"), result)
            .await
    }

    async fn fail(&self, job_id: &str, failure: &JobFailure) -> Result<Report, ApiError> {
        self.report(format!("/replay-analysis/jobs/{job_id}/failure"), failure)
            .await
    }
}
