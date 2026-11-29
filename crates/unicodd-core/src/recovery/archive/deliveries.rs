use super::routes::{self, Attempt, OwnerResult, PathResult, Profile, Route};
use super::{
    authorized_release, canonical_dispatch, digest, normalize, stage_dispatch, Archive, Dataset,
    Dispatch, EngineError, Evidence, Form, Handoff, Operation, Release, Report,
};
use crate::recovery::{
    bad_input, distinct, invalid, option, Context, TextTransfer, Transition, VERSION,
};
use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct DeliveryExercise {
    version: u32,
    max_attempts: usize,
    history: [Observation; 3],
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Observation {
    id: String,
    receipt: String,
    profile: Profile,
    authority: String,
    raw_path: String,
    endpoint: String,
    transport: u16,
    owner_result: OwnerResult,
    path_result: PathResult,
}

#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub(in crate::recovery) struct DeliveryLedger {
    release_digest: String,
    attempts: Vec<Attempt>,
}

impl DeliveryExercise {
    pub(in crate::recovery) fn validate(&self, data: &Dataset) -> Result<(), EngineError> {
        let archive = data
            .archive
            .as_ref()
            .ok_or_else(|| invalid("The delivery ledger needs the canonical archive."))?;
        let [a1, b1, b2] = &self.history;
        if self.version != VERSION
            || self.max_attempts != 6
            || a1.id != "A1"
            || b1.id != "B1"
            || b2.id != "B2"
            || a1.receipt != archive.sources[0].id
            || b1.receipt != archive.sources[1].id
            || b2.receipt != b1.receipt
            || a1.profile != Profile::Transitional
            || b1.profile != Profile::Transitional
            || b2.profile != Profile::Nontransitional
            || a1.owner_result != OwnerResult::Accepted
            || a1.path_result != PathResult::Matched
            || b1.owner_result != OwnerResult::Rejected
            || b1.path_result != PathResult::Unchecked
            || b2.owner_result != OwnerResult::Accepted
            || b2.path_result != PathResult::Miss
            || b1.authority != b2.authority
            || b1.raw_path != archive.sources[1].path
            || b2.raw_path != normalize(&b1.raw_path, Form::NFC)?
        {
            return Err(invalid(
                "The gateway ledger must retain the confirmed sweep and both failed observations.",
            ));
        }
        let history = self
            .history(archive)
            .ok_or_else(|| invalid("Invalid archived delivery request."))?;
        if !self.history.iter().zip(history).all(|(saved, actual)| {
            actual.endpoint.as_deref() == Some(&saved.endpoint)
                && actual.transport == Some(saved.transport)
                && actual.owner_result == saved.owner_result
                && actual.path_result == saved.path_result
        }) {
            return Err(invalid(
                "The archived attempts do not match the registry and lossless path rules.",
            ));
        }
        Ok(())
    }

    fn history(&self, archive: &Archive) -> Option<Vec<Attempt>> {
        self.history
            .iter()
            .map(|entry| {
                let source = archive
                    .sources
                    .iter()
                    .find(|source| source.id == entry.receipt)?;
                routes::attempt(
                    archive,
                    source,
                    &entry.authority,
                    &entry.raw_path,
                    entry.profile,
                )
                .ok()
            })
            .collect()
    }

    fn checked_attempts(
        &self,
        archive: &Archive,
        history: &[Attempt],
        scope: &str,
        stored: &DeliveryLedger,
    ) -> Option<Vec<Attempt>> {
        if stored.release_digest != scope || stored.attempts.len() > self.max_attempts {
            return None;
        }
        let mut confirmed: Vec<_> = history
            .iter()
            .filter_map(|attempt| attempt.confirmation.as_ref())
            .collect();
        for saved in &stored.attempts {
            let source = archive
                .sources
                .iter()
                .find(|source| source.id == saved.receipt)?;
            if confirmed.iter().any(|route| route.receipt == saved.receipt)
                || routes::attempt(
                    archive,
                    source,
                    &saved.authority,
                    &saved.raw_path,
                    Profile::Nontransitional,
                )
                .ok()
                .as_ref()
                    != Some(saved)
            {
                return None;
            }
            confirmed.extend(saved.confirmation.as_ref());
        }
        Some(stored.attempts.clone())
    }

    fn confirmations(
        archive: &Archive,
        history: &[Attempt],
        attempts: &[Attempt],
    ) -> Option<Vec<Route>> {
        archive
            .sources
            .iter()
            .map(|source| {
                history
                    .iter()
                    .chain(attempts)
                    .filter_map(|attempt| attempt.confirmation.as_ref())
                    .find(|route| routes::authorized(archive, source, route))
                    .cloned()
            })
            .collect()
    }

    fn rows(
        &self,
        archive: &Archive,
        history: &[Attempt],
        attempts: &[Attempt],
        release: Option<&Release>,
        filed: Option<&Dispatch>,
        report: &mut Report,
    ) {
        for source in &archive.sources {
            let confirmed = history
                .iter()
                .chain(attempts)
                .any(|attempt| attempt.receipt == source.id && attempt.confirmation.is_some())
                || filed.is_some_and(|evidence| {
                    evidence
                        .routes
                        .iter()
                        .any(|route| route.receipt == source.id)
                });
            let row = report.row(
                &source.id,
                [
                    source.registration.as_str(),
                    source.owner.as_str(),
                    match (release.is_some(), confirmed) {
                        (false, _) => "Release verification required",
                        (true, true) => "Confirmed",
                        (true, false) => "Pending",
                    },
                ],
            );
            row.transfer = Some(TextTransfer {
                label: "Use receipt ID",
                text: source.id.clone(),
            });
        }
        for (record, attempt) in self.history.iter().zip(history) {
            attempt.rows(&record.id, record.profile, report);
        }
        for (index, attempt) in attempts.iter().enumerate() {
            attempt.rows(
                &format!("Retry {}", index + 1),
                Profile::Nontransitional,
                report,
            );
        }
        if let Some(evidence) = filed {
            for route in &evidence.routes {
                report.row(
                    "Filed confirmation",
                    [&route.receipt, &route.endpoint, &route.path],
                );
            }
        }
    }

    fn report_rows(evidence: &Dispatch, report: &mut Report) {
        for route in &evidence.routes {
            report.row(
                "Vault confirmation",
                [&route.receipt, &route.endpoint, &route.host, &route.path],
            );
        }
        report.row(
            "Receiver capture",
            [
                format!("{} bytes", evidence.capture.len()),
                evidence.capture_digest.clone(),
            ],
        );
    }

    pub(super) fn run(
        &self,
        data: &Dataset,
        archive: &Archive,
        command: Operation,
        args: &[&str],
        prior: Option<&Evidence>,
        staged: Option<&Handoff>,
        committed: Option<&Handoff>,
        report: &mut Report,
    ) -> Result<(), EngineError> {
        report.transition = Some(Transition::Unchanged);
        if let (Operation::Resolve, [profile, receipt, url]) = (command, args) {
            return routes::delivery_trace(
                archive,
                receipt,
                url,
                option(profile, 0, "transitional or nontransitional")?,
                report,
            );
        }
        if !matches!(
            (command, args),
            (Operation::Deliveries | Operation::ReviewDeliveries, [])
                | (Operation::RetryDelivery, [_, _, _])
        ) {
            return Err(invalid(
                "This operation is unavailable for the delivery ledger.",
            ));
        }
        let history = self.history(archive).expect("validated archived attempts");
        let release = authorized_release(archive, data, prior);
        report.check("release-required", release.is_some());
        let Some(release) = release else {
            if matches!(command, Operation::Deliveries) {
                self.rows(archive, &history, &[], None, None, report);
            }
            if matches!(command, Operation::ReviewDeliveries) {
                report.context = Context::default();
            }
            return Ok(());
        };
        let receipt_seals: Vec<_> = release
            .outbox
            .iter()
            .map(|source| (&source.id, &source.digest))
            .collect();
        let scope = digest(
            &serde_json::to_vec(&(
                &data.incident,
                &data.revision,
                &release.identities,
                receipt_seals,
            ))
            .expect("serializable release bindings"),
        );
        let stored = report.context.delivery_ledger.as_ref();
        let checked =
            stored.and_then(|ledger| self.checked_attempts(archive, &history, &scope, ledger));
        let stale = stored.is_some() && checked.is_none();
        let mut attempts = checked.unwrap_or_default();
        let filed = match data.prior_evidence(committed) {
            Some(Evidence::Dispatch { evidence })
                if evidence.release == release && archive.valid_dispatch(data, evidence) =>
            {
                Some(evidence)
            }
            _ => None,
        };

        match (command, args) {
            (Operation::Deliveries, []) => {
                self.rows(archive, &history, &attempts, Some(&release), filed, report)
            }
            (Operation::ReviewDeliveries, []) => {
                if let Some(filed) = filed {
                    report.handoff = committed.cloned();
                    Self::report_rows(filed, report);
                } else if committed.is_some() || stale {
                    report.check("recorded-proof", false);
                } else if let Some(routes) = Self::confirmations(archive, &history, &attempts) {
                    let evidence = canonical_dispatch(archive, release, routes);
                    report.check("recorded-proof", staged.is_none() || matches!(data.prior_evidence(staged), Some(Evidence::Dispatch { evidence: old }) if *old == evidence));
                    if report.solved {
                        Self::report_rows(&evidence, report);
                        report.handoff = Some(data.handoff(Evidence::Dispatch { evidence }));
                    }
                } else if staged.is_some() {
                    report.check("recorded-proof", false);
                }
                report.context = if stale || !report.solved {
                    Context::default()
                } else {
                    Context {
                        delivery_ledger: Some(DeliveryLedger {
                            release_digest: scope,
                            attempts,
                        }),
                        ..Context::default()
                    }
                };
            }
            (Operation::RetryDelivery, [receipt, authority, raw_path]) => {
                let source = archive
                    .sources
                    .iter()
                    .find(|source| source.id == *receipt)
                    .ok_or_else(|| {
                        bad_input("Choose an exact receipt ID from the verified outbox.", 0)
                    })?;
                let attempt = routes::attempt(
                    archive,
                    source,
                    authority,
                    raw_path,
                    Profile::Nontransitional,
                )?;
                if committed.is_some() && filed.is_none() {
                    report.check("recorded-proof", false);
                    return Ok(());
                }
                let sealed = filed
                    .and_then(|evidence| {
                        evidence
                            .routes
                            .iter()
                            .find(|route| route.receipt == *receipt)
                    })
                    .or_else(|| {
                        history
                            .iter()
                            .chain(&attempts)
                            .filter_map(|attempt| attempt.confirmation.as_ref())
                            .find(|route| route.receipt == *receipt)
                    });
                if let Some(sealed) = sealed {
                    let matches = attempt.confirmation.as_ref() == Some(sealed);
                    report.check("already-sealed", matches);
                    report.row(
                        "Sealed confirmation",
                        [
                            sealed.receipt.as_str(),
                            &sealed.endpoint,
                            &sealed.path,
                            "No additional attempt",
                        ],
                    );
                    return Ok(());
                }
                attempt.rows("Retry result", Profile::Nontransitional, report);
                report.check("route-authorized", attempt.confirmation.is_some());
                attempts.push(attempt);
                if attempts.len() > self.max_attempts {
                    attempts.remove(0);
                }
                if let Some(routes) = Self::confirmations(archive, &history, &attempts) {
                    report.check(
                        "distinct-endpoints",
                        distinct(routes.iter().map(|route| route.endpoint.as_str())),
                    );
                    if report.solved {
                        stage_dispatch(data, archive, release, routes, report);
                    }
                }
                report.context = Context {
                    delivery_ledger: Some(DeliveryLedger {
                        release_digest: scope,
                        attempts,
                    }),
                    ..Context::default()
                };
                report.transition = Some(Transition::ReplaceWorkspace);
            }
            _ => {
                return Err(invalid(
                    "This operation is unavailable for the delivery ledger.",
                ))
            }
        }
        Ok(())
    }
}
