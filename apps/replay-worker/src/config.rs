//! Worker settings read from the environment.

use std::time::Duration;

const DEFAULT_POLL_INTERVAL: Duration = Duration::from_secs(60);

/// Settings of the worker.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Config {
    pub api_url: String,
    pub token: String,
    pub ballchasing_api_key: String,
    pub poll_interval: Duration,
}

impl Config {
    /// Reads the settings through `var`, naming every missing or invalid variable.
    pub fn from_env(var: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let mut missing = Vec::new();
        let mut required = |name: &'static str| {
            let value = var(name).map(|value| value.trim().to_string());
            match value {
                Some(value) if !value.is_empty() => value,
                _ => {
                    missing.push(name);
                    String::new()
                }
            }
        };
        let api_url = required("SARPBC_API_URL");
        let token = required("REPLAY_WORKER_TOKEN");
        let ballchasing_api_key = required("BALLCHASING_API_KEY");
        if !missing.is_empty() {
            return Err(format!(
                "missing environment variables: {}",
                missing.join(", ")
            ));
        }
        let poll_interval = match var("POLL_INTERVAL_SECONDS").filter(|v| !v.trim().is_empty()) {
            None => DEFAULT_POLL_INTERVAL,
            Some(value) => value
                .trim()
                .parse::<u64>()
                .ok()
                .filter(|seconds| *seconds > 0)
                .map(Duration::from_secs)
                .ok_or("POLL_INTERVAL_SECONDS must be a positive number of seconds")?,
        };
        Ok(Self {
            api_url: api_url.trim_end_matches('/').to_string(),
            token,
            ballchasing_api_key,
            poll_interval,
        })
    }
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::*;

    fn env(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| ((*k).to_string(), (*v).to_string()))
            .collect();
        move |name| map.get(name).cloned()
    }

    #[test]
    fn names_every_missing_variable() {
        let error = Config::from_env(env(&[("SARPBC_API_URL", "http://api")])).unwrap_err();
        assert_eq!(
            error,
            "missing environment variables: REPLAY_WORKER_TOKEN, BALLCHASING_API_KEY"
        );
    }

    #[test]
    fn reads_the_settings() {
        let config = Config::from_env(env(&[
            ("SARPBC_API_URL", "http://api/"),
            ("REPLAY_WORKER_TOKEN", "token"),
            ("BALLCHASING_API_KEY", "key"),
            ("POLL_INTERVAL_SECONDS", "5"),
        ]))
        .unwrap();
        assert_eq!(config.api_url, "http://api");
        assert_eq!(config.poll_interval, Duration::from_secs(5));
        assert!(
            Config::from_env(env(&[
                ("SARPBC_API_URL", "a"),
                ("REPLAY_WORKER_TOKEN", "b"),
                ("BALLCHASING_API_KEY", "c"),
                ("POLL_INTERVAL_SECONDS", "0"),
            ]))
            .is_err()
        );
    }
}
